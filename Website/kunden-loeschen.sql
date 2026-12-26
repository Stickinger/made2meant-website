-- ============================================================
-- Shop-Admin → Kunden: Kundenkonto löschen
-- Einmal in Supabase ausführen (SQL Editor).
--
-- Löscht das Anmelde-Konto einer Kundin / eines Kunden.
--  - Das Profil wird mitgelöscht.
--  - Bestellungen bleiben erhalten (Buchhaltung), sie hängen danach an keinem Konto mehr.
--  - Admin-Konten und das eigene Konto können so nicht gelöscht werden.
-- Nur Admins dürfen die Funktion ausführen (is_admin()).
-- ============================================================
CREATE OR REPLACE FUNCTION public.admin_delete_customer(p_user_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Keine Berechtigung.'; END IF;
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'Kein Konto angegeben.'; END IF;
  IF p_user_id = auth.uid() THEN RAISE EXCEPTION 'Das eigene Konto kann hier nicht gelöscht werden.'; END IF;
  IF EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = p_user_id) THEN
    RAISE EXCEPTION 'Admin-Konten können hier nicht gelöscht werden.';
  END IF;
  DELETE FROM auth.users WHERE id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Konto nicht gefunden.'; END IF;
END $$;

REVOKE ALL ON FUNCTION public.admin_delete_customer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_customer(uuid) TO authenticated;
