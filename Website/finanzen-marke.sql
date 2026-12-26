-- ============================================================
-- Finanzen: Logo je Rechnung (made2meant oder Tinkertraum)
-- Einmal im Supabase SQL-Editor ausführen. Mehrfach ausführen schadet nicht.
--
-- Firmendaten, Bank und Nummernkreis bleiben für beide Marken gleich.
-- Bestehende Rechnungen behalten das made2meant-Logo, mit dem sie
-- ausgestellt wurden. Bei Entwürfen kann das Logo gewählt werden, nach
-- dem Ausstellen ist es fest (der Trigger fin__invoices_guard sperrt
-- jede Änderung an ausgestellten Rechnungen).
-- ============================================================
ALTER TABLE fin_invoices
  ADD COLUMN IF NOT EXISTS brand text NOT NULL DEFAULT 'made2meant'
  CHECK (brand IN ('made2meant', 'tinkertraum'));
