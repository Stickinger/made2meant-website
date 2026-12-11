-- MADE2MEANT — Bestellpositionen abhaken ("erledigt")
-- Einmalig ausführen. Leer = noch offen, Zeitpunkt = wann abgehakt.
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS done_at timestamptz;
