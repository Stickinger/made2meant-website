-- ============================================================
-- MADE2MEANT — Finanzen: frühere Rechnungen nacherfassen
-- und Nummernformat RE-M2M-01, RE-M2M-02, …
-- Nach finanzen-setup.sql ausführen (einmalig).
--
--  * Rechnungen, die schon außerhalb des Systems ausgestellt wurden,
--    können mit ihrer echten Nummer und ihrem echten Datum eingetragen
--    werden (Kennzeichen "legacy"). Das Original bleibt die gültige Rechnung.
--  * Der Nummernkreis zählt danach automatisch hinter der höchsten
--    eingetragenen Nummer weiter.
--  * Nummernformat einstellbar: mit oder ohne Jahr, Anzahl der Stellen.
-- ============================================================

-- 1. Kennzeichen für nacherfasste Rechnungen
ALTER TABLE fin_invoices ADD COLUMN IF NOT EXISTS legacy boolean NOT NULL DEFAULT false;

-- 2. Schutz-Trigger: das Kennzeichen darf der Browser nie selbst setzen
CREATE OR REPLACE FUNCTION fin__invoices_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE bypass boolean := coalesce(current_setting('fin.bypass', true), '') = '1';
BEGIN
  IF bypass THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.status := 'draft'; NEW.kind := 'invoice'; NEW.legacy := false;
    NEW.number := NULL; NEW.number_year := NULL; NEW.number_seq := NULL;
    NEW.customer_snapshot := NULL; NEW.seller_snapshot := NULL;
    NEW.cancels_id := NULL; NEW.cancelled_by_id := NULL;
    NEW.issued_at := NULL; NEW.issued_by := NULL; NEW.issue_date := NULL;
    NEW.net_total := 0; NEW.tax_total := 0; NEW.gross_total := 0;
    NEW.created_by := auth.uid();
    RETURN NEW;
  END IF;

  IF OLD.status <> 'draft' THEN
    RAISE EXCEPTION 'Ausgestellte Rechnungen können nicht geändert oder gelöscht werden. Bitte stornieren.';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;

  -- Entwurf: diese Felder darf der Browser nie selbst setzen
  NEW.status := 'draft'; NEW.kind := OLD.kind; NEW.legacy := false;
  NEW.number := NULL; NEW.number_year := NULL; NEW.number_seq := NULL;
  NEW.customer_snapshot := NULL; NEW.seller_snapshot := NULL;
  NEW.cancels_id := NULL; NEW.cancelled_by_id := NULL;
  NEW.issued_at := NULL; NEW.issued_by := NULL; NEW.issue_date := NULL;
  NEW.created_by := OLD.created_by; NEW.created_at := OLD.created_at;
  RETURN NEW;
END $$;

-- 3. Nächste Rechnungsnummer: Format aus den Einstellungen
--    with_year = true  → RE-2026-0001 (Zähler beginnt jedes Jahr neu)
--    with_year = false → RE-M2M-02    (ein durchgehender Zähler, Schlüssel 0)
CREATE OR REPLACE FUNCTION fin__next_number(p_year int, p_cfg jsonb, OUT o_seq int, OUT o_number text)
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  with_year boolean := coalesce((p_cfg ->> 'with_year')::boolean, true);
  digits    int := least(greatest(coalesce((p_cfg ->> 'digits')::int, 4), 1), 8);
  k         int := CASE WHEN with_year THEN p_year ELSE 0 END;
  s         text;
BEGIN
  INSERT INTO fin_counters (year, last_seq)
  VALUES (k, greatest(coalesce((p_cfg ->> 'start_seq')::int, 1), 1) - 1)
  ON CONFLICT (year) DO NOTHING;
  UPDATE fin_counters SET last_seq = last_seq + 1 WHERE year = k RETURNING last_seq INTO o_seq;
  s := o_seq::text;
  IF length(s) < digits THEN s := lpad(s, digits, '0'); END IF;
  o_number := coalesce(p_cfg ->> 'prefix', 'RE-') || CASE WHEN with_year THEN p_year || '-' ELSE '' END || s;
END $$;

-- 4. Frühere Rechnung eintragen: echte Nummer + echtes Datum, danach eingefroren
CREATE OR REPLACE FUNCTION fin_record_legacy_invoice(p_id uuid, p_number text, p_issue_date date) RETURNS fin_invoices
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  inv  fin_invoices;
  cust fin_customers;
  cfg  jsonb;
  today date := (now() AT TIME ZONE 'Europe/Vienna')::date;
  num  text := trim(coalesce(p_number, ''));
  yr   int;
  with_year boolean;
  base text; rest text;
  n int; zero int; seq int;
BEGIN
  IF NOT is_admin_mfa() THEN RAISE EXCEPTION 'Keine Berechtigung.'; END IF;
  IF num = '' THEN RAISE EXCEPTION 'Bitte die Rechnungsnummer eintragen.'; END IF;
  IF length(num) > 40 THEN RAISE EXCEPTION 'Die Rechnungsnummer ist zu lang.'; END IF;
  IF p_issue_date IS NULL THEN RAISE EXCEPTION 'Bitte das Rechnungsdatum eintragen.'; END IF;
  IF p_issue_date > today THEN RAISE EXCEPTION 'Das Rechnungsdatum darf nicht in der Zukunft liegen.'; END IF;

  SELECT * INTO inv FROM fin_invoices WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Rechnung nicht gefunden.'; END IF;
  IF inv.status <> 'draft' THEN RAISE EXCEPTION 'Diese Rechnung ist bereits ausgestellt.'; END IF;

  SELECT * INTO cust FROM fin_customers WHERE id = inv.customer_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Bitte zuerst einen Kunden auswählen.'; END IF;

  SELECT count(*), count(*) FILTER (WHERE tax_rate = 0) INTO n, zero
    FROM fin_invoice_items WHERE invoice_id = p_id;
  IF n = 0 THEN RAISE EXCEPTION 'Die Rechnung hat keine Positionen.'; END IF;
  IF zero > 0 AND coalesce(trim(inv.tax_note), '') = '' THEN
    RAISE EXCEPTION 'Bei 0 %% Umsatzsteuer muss der Grund angegeben werden.';
  END IF;

  IF EXISTS (SELECT 1 FROM fin_invoices WHERE upper(number) = upper(num)) THEN
    RAISE EXCEPTION 'Die Rechnungsnummer % gibt es schon.', num;
  END IF;

  SELECT value INTO cfg FROM fin_settings WHERE id = 1;
  yr := extract(year FROM p_issue_date)::int;
  with_year := coalesce((cfg ->> 'with_year')::boolean, true);
  base := coalesce(cfg ->> 'prefix', 'RE-') || CASE WHEN with_year THEN yr || '-' ELSE '' END;

  -- Passt die Nummer zum eigenen Nummernkreis, zählt er dahinter weiter
  IF upper(left(num, length(base))) = upper(base) THEN
    rest := substr(num, length(base) + 1);
    IF rest ~ '^[0-9]{1,9}$' THEN
      seq := rest::int;
      INSERT INTO fin_counters (year, last_seq)
      VALUES (CASE WHEN with_year THEN yr ELSE 0 END, seq)
      ON CONFLICT (year) DO UPDATE SET last_seq = greatest(fin_counters.last_seq, EXCLUDED.last_seq);
    END IF;
  END IF;

  PERFORM set_config('fin.bypass', '1', true);
  UPDATE fin_invoices SET
    status = 'issued', legacy = true, number = num, number_year = yr, number_seq = seq,
    issue_date = p_issue_date,
    delivery_date = coalesce(delivery_date, p_issue_date),
    due_date = coalesce(due_date, p_issue_date + coalesce(cust.terms_days, (cfg ->> 'terms_days')::int, 14)),
    customer_snapshot = to_jsonb(cust) - 'notes' - 'user_id' - 'created_at',
    seller_snapshot = cfg,
    net_total   = (SELECT sum(line_net)   FROM fin_invoice_items WHERE invoice_id = p_id),
    tax_total   = (SELECT sum(line_tax)   FROM fin_invoice_items WHERE invoice_id = p_id),
    gross_total = (SELECT sum(line_gross) FROM fin_invoice_items WHERE invoice_id = p_id),
    issued_at = now(), issued_by = auth.uid()
  WHERE id = p_id RETURNING * INTO inv;
  PERFORM set_config('fin.bypass', '', true);
  RETURN inv;
END $$;

-- 5. Übersicht neu anlegen (damit die neue Spalte "legacy" enthalten ist)
DROP VIEW IF EXISTS fin_invoice_overview;
CREATE VIEW fin_invoice_overview WITH (security_invoker = true) AS
SELECT i.*,
       coalesce(p.paid, 0)                 AS paid_total,
       i.gross_total - coalesce(p.paid, 0) AS open_total,
       p.last_paid_on
  FROM fin_invoices i
  LEFT JOIN (SELECT invoice_id, sum(amount) AS paid, max(paid_on) AS last_paid_on
               FROM fin_payments GROUP BY invoice_id) p ON p.invoice_id = i.id;
REVOKE ALL ON fin_invoice_overview FROM anon;

-- 6. Rechte
REVOKE EXECUTE ON FUNCTION fin__next_number(int, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION fin_record_legacy_invoice(uuid, text, date) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION fin_record_legacy_invoice(uuid, text, date) TO authenticated;

-- 7. Nummernformat: RE-M2M-01, RE-M2M-02, … (ohne Jahr, zweistellig)
UPDATE fin_settings
   SET value = value || jsonb_build_object('prefix', 'RE-M2M-', 'with_year', false, 'digits', 2),
       updated_at = now()
 WHERE id = 1;
