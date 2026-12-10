-- ============================================================
-- MADE2MEANT — Finanzen: Kunden, Rechnungen, Zahlungen
-- Im Supabase SQL Editor ausführen (einmalig, nach admin-fix.sql).
--
-- Grundsätze:
--  * Zugriff NUR für Admins, die sich mit zweitem Faktor (Authenticator-App)
--    angemeldet haben  → is_admin_mfa()
--  * Rechnungsnummern sind fortlaufend und lückenlos, vergeben nur vom Server
--  * Ausgestellte Rechnungen sind unveränderbar; Korrektur nur per Storno
--  * Jede Änderung landet im Protokoll (fin_audit), das niemand ändern kann
-- ============================================================

-- 0. Strenge Admin-Prüfung: Admin UND mit zweitem Faktor angemeldet
CREATE OR REPLACE FUNCTION is_admin_mfa() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM admins WHERE user_id = auth.uid())
     AND coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

-- 1. Einstellungen (Firmendaten für die Rechnung, Nummernkreis, Zahlungsziel)
CREATE TABLE IF NOT EXISTS fin_settings (
  id         int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  value      jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz DEFAULT now()
);
INSERT INTO fin_settings (id, value) VALUES (1, jsonb_build_object(
  'name', 'Made2Meant GmbH', 'street', 'Franz Broschek-Platz 5a', 'zip', '2514',
  'city', 'Möllersdorf', 'country', 'Österreich', 'uid', 'ATU83641329',
  'fn', 'FN 684401 y', 'court', 'Landesgericht Wiener Neustadt',
  'email', 'office@made2meant.com', 'phone', '+43 677 61429936', 'web', 'made2meant.com',
  'bank', '', 'iban', '', 'bic', '',
  'prefix', 'RE-', 'start_seq', 1, 'terms_days', 14,
  'footer', 'Vielen Dank für deinen Auftrag!'
)) ON CONFLICT (id) DO NOTHING;

-- 2. Kunden (privat und Firma)
CREATE TABLE IF NOT EXISTS fin_customers (
  id          uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  type        text NOT NULL DEFAULT 'privat' CHECK (type IN ('privat', 'firma')),
  company     text,
  first_name  text,
  last_name   text,
  email       text,
  phone       text,
  street      text,
  zip         text,
  city        text,
  country     text DEFAULT 'Österreich',
  uid_number  text,
  terms_days  int,
  notes       text,
  user_id     uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  timestamptz DEFAULT now()
);

-- 3. Rechnungen
CREATE TABLE IF NOT EXISTS fin_invoices (
  id                uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  status            text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'cancelled')),
  kind              text NOT NULL DEFAULT 'invoice' CHECK (kind IN ('invoice', 'storno')),
  number            text UNIQUE,
  number_year       int,
  number_seq        int,
  customer_id       uuid REFERENCES fin_customers(id) ON DELETE RESTRICT,
  customer_snapshot jsonb,
  seller_snapshot   jsonb,
  order_id          uuid REFERENCES orders(id) ON DELETE SET NULL,
  issue_date        date,
  delivery_date     date,
  due_date          date,
  tax_note          text,
  notes             text,
  net_total         numeric(12,2) NOT NULL DEFAULT 0,
  tax_total         numeric(12,2) NOT NULL DEFAULT 0,
  gross_total       numeric(12,2) NOT NULL DEFAULT 0,
  cancels_id        uuid REFERENCES fin_invoices(id),
  cancelled_by_id   uuid REFERENCES fin_invoices(id),
  issued_at         timestamptz,
  issued_by         uuid,
  created_at        timestamptz DEFAULT now(),
  created_by        uuid
);
-- Pro Shop-Bestellung höchstens eine gültige Rechnung
CREATE UNIQUE INDEX IF NOT EXISTS fin_invoices_one_per_order
  ON fin_invoices (order_id)
  WHERE order_id IS NOT NULL AND kind = 'invoice' AND status IN ('draft', 'issued');

CREATE TABLE IF NOT EXISTS fin_invoice_items (
  id             uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  invoice_id     uuid NOT NULL REFERENCES fin_invoices(id) ON DELETE CASCADE,
  pos            int NOT NULL DEFAULT 1,
  description    text NOT NULL,
  quantity       numeric(12,3) NOT NULL DEFAULT 1,
  unit           text DEFAULT 'Stk.',
  unit_price     numeric(12,4) NOT NULL DEFAULT 0,
  price_is_gross boolean NOT NULL DEFAULT false,
  tax_rate       numeric(5,2) NOT NULL DEFAULT 20 CHECK (tax_rate >= 0 AND tax_rate < 100),
  line_net       numeric(12,2) NOT NULL DEFAULT 0,
  line_tax       numeric(12,2) NOT NULL DEFAULT 0,
  line_gross     numeric(12,2) NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS fin_invoice_items_invoice ON fin_invoice_items (invoice_id);

-- 4. Kontobewegungen aus dem Bank-Import (nur zugeordnete Eingänge)
CREATE TABLE IF NOT EXISTS fin_bank_tx (
  id           uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  hash         text NOT NULL UNIQUE,
  booking_date date,
  amount       numeric(12,2) NOT NULL,
  partner_name text,
  partner_iban text,
  reference    text,
  created_at   timestamptz DEFAULT now()
);

-- 5. Zahlungen
CREATE TABLE IF NOT EXISTS fin_payments (
  id         uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  invoice_id uuid NOT NULL REFERENCES fin_invoices(id) ON DELETE RESTRICT,
  paid_on    date NOT NULL,
  amount     numeric(12,2) NOT NULL CHECK (amount <> 0),
  method     text NOT NULL DEFAULT 'ueberweisung',
  reference  text,
  bank_tx_id uuid REFERENCES fin_bank_tx(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now(),
  created_by uuid
);
CREATE INDEX IF NOT EXISTS fin_payments_invoice ON fin_payments (invoice_id);

-- 6. Nummernkreis (kein direkter Zugriff, nur über die Funktionen unten)
CREATE TABLE IF NOT EXISTS fin_counters (
  year     int PRIMARY KEY,
  last_seq int NOT NULL
);

-- 7. Protokoll (nur lesbar)
CREATE TABLE IF NOT EXISTS fin_audit (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at         timestamptz NOT NULL DEFAULT now(),
  user_id    uuid,
  user_email text,
  table_name text NOT NULL,
  row_id     text,
  action     text NOT NULL,
  old_row    jsonb,
  new_row    jsonb
);

-- ------------------------------------------------------------
-- Trigger: Beträge je Zeile rechnet immer der Server
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION fin__items_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  st text;
  bypass boolean := coalesce(current_setting('fin.bypass', true), '') = '1';
  r numeric;
BEGIN
  IF NOT bypass THEN
    SELECT status INTO st FROM fin_invoices
     WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.invoice_id ELSE NEW.invoice_id END;
    IF FOUND AND st <> 'draft' THEN
      RAISE EXCEPTION 'Ausgestellte Rechnungen können nicht geändert werden.';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;

  r := NEW.tax_rate / 100;
  IF NEW.price_is_gross THEN
    NEW.line_gross := round(NEW.quantity * NEW.unit_price, 2);
    NEW.line_net   := round(NEW.line_gross / (1 + r), 2);
    NEW.line_tax   := NEW.line_gross - NEW.line_net;
  ELSE
    NEW.line_net   := round(NEW.quantity * NEW.unit_price, 2);
    NEW.line_tax   := round(NEW.line_net * r, 2);
    NEW.line_gross := NEW.line_net + NEW.line_tax;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION fin__items_totals() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE inv uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.invoice_id ELSE NEW.invoice_id END;
BEGIN
  UPDATE fin_invoices i SET
    net_total   = coalesce((SELECT sum(line_net)   FROM fin_invoice_items WHERE invoice_id = inv), 0),
    tax_total   = coalesce((SELECT sum(line_tax)   FROM fin_invoice_items WHERE invoice_id = inv), 0),
    gross_total = coalesce((SELECT sum(line_gross) FROM fin_invoice_items WHERE invoice_id = inv), 0)
  WHERE i.id = inv;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS fin_items_guard ON fin_invoice_items;
CREATE TRIGGER fin_items_guard BEFORE INSERT OR UPDATE OR DELETE ON fin_invoice_items
  FOR EACH ROW EXECUTE FUNCTION fin__items_guard();
DROP TRIGGER IF EXISTS fin_items_totals ON fin_invoice_items;
CREATE TRIGGER fin_items_totals AFTER INSERT OR UPDATE OR DELETE ON fin_invoice_items
  FOR EACH ROW EXECUTE FUNCTION fin__items_totals();

-- ------------------------------------------------------------
-- Trigger: Rechnungen — nur Entwürfe sind änderbar/löschbar,
-- Nummer und Status setzt ausschließlich der Server
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION fin__invoices_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE bypass boolean := coalesce(current_setting('fin.bypass', true), '') = '1';
BEGIN
  IF bypass THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.status := 'draft'; NEW.kind := 'invoice';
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
  NEW.status := 'draft'; NEW.kind := OLD.kind;
  NEW.number := NULL; NEW.number_year := NULL; NEW.number_seq := NULL;
  NEW.customer_snapshot := NULL; NEW.seller_snapshot := NULL;
  NEW.cancels_id := NULL; NEW.cancelled_by_id := NULL;
  NEW.issued_at := NULL; NEW.issued_by := NULL; NEW.issue_date := NULL;
  NEW.created_by := OLD.created_by; NEW.created_at := OLD.created_at;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS fin_invoices_guard ON fin_invoices;
CREATE TRIGGER fin_invoices_guard BEFORE INSERT OR UPDATE OR DELETE ON fin_invoices
  FOR EACH ROW EXECUTE FUNCTION fin__invoices_guard();

-- Zahlungen nur auf ausgestellte Rechnungen
CREATE OR REPLACE FUNCTION fin__payments_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE st text; k text;
BEGIN
  SELECT status, kind INTO st, k FROM fin_invoices WHERE id = NEW.invoice_id;
  IF st = 'draft' OR k <> 'invoice' THEN
    RAISE EXCEPTION 'Zahlungen können nur auf ausgestellte Rechnungen gebucht werden.';
  END IF;
  IF TG_OP = 'INSERT' THEN NEW.created_by := auth.uid(); END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS fin_payments_guard ON fin_payments;
CREATE TRIGGER fin_payments_guard BEFORE INSERT OR UPDATE ON fin_payments
  FOR EACH ROW EXECUTE FUNCTION fin__payments_guard();

-- ------------------------------------------------------------
-- Protokoll-Trigger
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION fin__audit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o jsonb; n jsonb;
BEGIN
  IF TG_OP <> 'INSERT' THEN o := to_jsonb(OLD); END IF;
  IF TG_OP <> 'DELETE' THEN n := to_jsonb(NEW); END IF;
  INSERT INTO fin_audit (user_id, user_email, table_name, row_id, action, old_row, new_row)
  VALUES (auth.uid(), auth.jwt() ->> 'email', TG_TABLE_NAME, coalesce(n ->> 'id', o ->> 'id'), TG_OP, o, n);
  RETURN NULL;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['fin_settings', 'fin_customers', 'fin_invoices', 'fin_invoice_items', 'fin_payments'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS fin_audit_trg ON %I', t);
    EXECUTE format('CREATE TRIGGER fin_audit_trg AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION fin__audit()', t);
  END LOOP;
END $$;

-- ------------------------------------------------------------
-- Nächste Rechnungsnummer (lückenlos, pro Jahr)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION fin__next_number(p_year int, p_cfg jsonb, OUT o_seq int, OUT o_number text)
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  INSERT INTO fin_counters (year, last_seq)
  VALUES (p_year, greatest(coalesce((p_cfg ->> 'start_seq')::int, 1), 1) - 1)
  ON CONFLICT (year) DO NOTHING;
  UPDATE fin_counters SET last_seq = last_seq + 1 WHERE year = p_year RETURNING last_seq INTO o_seq;
  o_number := coalesce(p_cfg ->> 'prefix', 'RE-') || p_year || '-' || lpad(o_seq::text, 4, '0');
END $$;

-- ------------------------------------------------------------
-- Rechnung ausstellen: Nummer vergeben, Daten einfrieren
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION fin_issue_invoice(p_id uuid) RETURNS fin_invoices
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  inv  fin_invoices;
  cust fin_customers;
  cfg  jsonb;
  d    date := (now() AT TIME ZONE 'Europe/Vienna')::date;
  n int; zero int; seq int; num text;
BEGIN
  IF NOT is_admin_mfa() THEN RAISE EXCEPTION 'Keine Berechtigung.'; END IF;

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

  SELECT value INTO cfg FROM fin_settings WHERE id = 1;
  SELECT o_seq, o_number INTO seq, num FROM fin__next_number(extract(year FROM d)::int, cfg);

  PERFORM set_config('fin.bypass', '1', true);
  UPDATE fin_invoices SET
    status = 'issued', number = num, number_year = extract(year FROM d)::int, number_seq = seq,
    issue_date = d,
    delivery_date = coalesce(delivery_date, d),
    due_date = coalesce(due_date, d + coalesce(cust.terms_days, (cfg ->> 'terms_days')::int, 14)),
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

-- ------------------------------------------------------------
-- Rechnung stornieren: erzeugt eine Stornorechnung mit eigener Nummer
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION fin_cancel_invoice(p_id uuid, p_reason text) RETURNS fin_invoices
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  inv fin_invoices;
  st  fin_invoices;
  cfg jsonb;
  d   date := (now() AT TIME ZONE 'Europe/Vienna')::date;
  seq int; num text;
BEGIN
  IF NOT is_admin_mfa() THEN RAISE EXCEPTION 'Keine Berechtigung.'; END IF;

  SELECT * INTO inv FROM fin_invoices WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Rechnung nicht gefunden.'; END IF;
  IF inv.status <> 'issued' OR inv.kind <> 'invoice' THEN
    RAISE EXCEPTION 'Nur ausgestellte, nicht stornierte Rechnungen können storniert werden.';
  END IF;

  SELECT value INTO cfg FROM fin_settings WHERE id = 1;
  SELECT o_seq, o_number INTO seq, num FROM fin__next_number(extract(year FROM d)::int, cfg);

  PERFORM set_config('fin.bypass', '1', true);
  INSERT INTO fin_invoices (status, kind, number, number_year, number_seq, customer_id, customer_snapshot,
    seller_snapshot, order_id, issue_date, delivery_date, tax_note, notes, cancels_id, issued_at, issued_by, created_by)
  VALUES ('issued', 'storno', num, extract(year FROM d)::int, seq, inv.customer_id, inv.customer_snapshot,
    cfg, inv.order_id, d, inv.delivery_date, inv.tax_note,
    'Storno zu Rechnung ' || inv.number || ' vom ' || to_char(inv.issue_date, 'DD.MM.YYYY')
      || CASE WHEN coalesce(trim(p_reason), '') <> '' THEN '. Grund: ' || trim(p_reason) ELSE '' END,
    inv.id, now(), auth.uid(), auth.uid())
  RETURNING * INTO st;

  INSERT INTO fin_invoice_items (invoice_id, pos, description, quantity, unit, unit_price, price_is_gross, tax_rate)
  SELECT st.id, pos, description, -quantity, unit, unit_price, price_is_gross, tax_rate
    FROM fin_invoice_items WHERE invoice_id = inv.id ORDER BY pos;

  UPDATE fin_invoices SET status = 'cancelled', cancelled_by_id = st.id WHERE id = inv.id;
  PERFORM set_config('fin.bypass', '', true);

  SELECT * INTO st FROM fin_invoices WHERE id = st.id;
  RETURN st;
END $$;

-- ------------------------------------------------------------
-- Übersicht: Rechnung + bezahlt + offen
-- ------------------------------------------------------------
CREATE OR REPLACE VIEW fin_invoice_overview WITH (security_invoker = true) AS
SELECT i.*,
       coalesce(p.paid, 0)                 AS paid_total,
       i.gross_total - coalesce(p.paid, 0) AS open_total,
       p.last_paid_on
  FROM fin_invoices i
  LEFT JOIN (SELECT invoice_id, sum(amount) AS paid, max(paid_on) AS last_paid_on
               FROM fin_payments GROUP BY invoice_id) p ON p.invoice_id = i.id;

-- ------------------------------------------------------------
-- Zugriffsrechte
-- ------------------------------------------------------------
ALTER TABLE fin_settings      ENABLE ROW LEVEL SECURITY;
ALTER TABLE fin_customers     ENABLE ROW LEVEL SECURITY;
ALTER TABLE fin_invoices      ENABLE ROW LEVEL SECURITY;
ALTER TABLE fin_invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE fin_bank_tx       ENABLE ROW LEVEL SECURITY;
ALTER TABLE fin_payments      ENABLE ROW LEVEL SECURITY;
ALTER TABLE fin_counters      ENABLE ROW LEVEL SECURITY;   -- keine Policy = kein Zugriff
ALTER TABLE fin_audit         ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['fin_settings', 'fin_customers', 'fin_invoices', 'fin_invoice_items', 'fin_bank_tx', 'fin_payments'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Admin mit 2FA" ON %I', t);
    EXECUTE format('CREATE POLICY "Admin mit 2FA" ON %I FOR ALL TO authenticated USING (is_admin_mfa()) WITH CHECK (is_admin_mfa())', t);
    EXECUTE format('REVOKE ALL ON %I FROM anon', t);
  END LOOP;
END $$;

DROP POLICY IF EXISTS "Admin mit 2FA liest Protokoll" ON fin_audit;
CREATE POLICY "Admin mit 2FA liest Protokoll" ON fin_audit FOR SELECT TO authenticated USING (is_admin_mfa());
REVOKE ALL ON fin_audit, fin_counters FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON fin_audit FROM authenticated;
REVOKE ALL ON fin_counters FROM authenticated;
REVOKE ALL ON fin_invoice_overview FROM anon;

REVOKE EXECUTE ON FUNCTION fin__next_number(int, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION fin_issue_invoice(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION fin_cancel_invoice(uuid, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION fin_issue_invoice(uuid) TO authenticated;
GRANT  EXECUTE ON FUNCTION fin_cancel_invoice(uuid, text) TO authenticated;
