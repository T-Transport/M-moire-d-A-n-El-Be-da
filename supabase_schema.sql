-- ============================================================================
-- Mémoire d'Aïn El Beïda — Schéma SQL complet, migration bilingue & sécurité
-- Script 100 % idempotent : peut être exécuté sans risque sur une base existante
-- À exécuter dans Supabase -> SQL Editor
-- ============================================================================

-- 1. Table principale des sépultures (`tombes`)
CREATE TABLE IF NOT EXISTS public.tombes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nom TEXT NOT NULL,
  prenom TEXT NOT NULL,
  nom_conjoint TEXT,
  nom_fr TEXT,
  nom_ar TEXT,
  prenom_fr TEXT,
  prenom_ar TEXT,
  nom_conjoint_fr TEXT,
  nom_conjoint_ar TEXT,
  notes TEXT,
  notes_fr TEXT,
  notes_ar TEXT,
  langue_reference TEXT NOT NULL DEFAULT 'fr',
  date_naissance TEXT,
  date_deces TEXT,
  carre TEXT NOT NULL,
  region_carre TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  gps_accuracy DOUBLE PRECISION,
  photo_url TEXT,
  statut TEXT NOT NULL DEFAULT 'en_attente',
  date_ajout TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Colonnes bilingues & GPS (migration sécurisée si la table existait déjà)
ALTER TABLE public.tombes ADD COLUMN IF NOT EXISTS nom_conjoint TEXT;
ALTER TABLE public.tombes ADD COLUMN IF NOT EXISTS gps_accuracy DOUBLE PRECISION;
ALTER TABLE public.tombes ADD COLUMN IF NOT EXISTS nom_fr TEXT;
ALTER TABLE public.tombes ADD COLUMN IF NOT EXISTS nom_ar TEXT;
ALTER TABLE public.tombes ADD COLUMN IF NOT EXISTS prenom_fr TEXT;
ALTER TABLE public.tombes ADD COLUMN IF NOT EXISTS prenom_ar TEXT;
ALTER TABLE public.tombes ADD COLUMN IF NOT EXISTS nom_conjoint_fr TEXT;
ALTER TABLE public.tombes ADD COLUMN IF NOT EXISTS nom_conjoint_ar TEXT;
ALTER TABLE public.tombes ADD COLUMN IF NOT EXISTS notes_fr TEXT;
ALTER TABLE public.tombes ADD COLUMN IF NOT EXISTS notes_ar TEXT;
ALTER TABLE public.tombes ADD COLUMN IF NOT EXISTS langue_reference TEXT NOT NULL DEFAULT 'fr';
ALTER TABLE public.tombes ADD COLUMN IF NOT EXISTS cimetiere_id TEXT DEFAULT 'ain-el-beida';
ALTER TABLE public.tombes ADD COLUMN IF NOT EXISTS wilaya_code TEXT DEFAULT '31';

-- Rétro-remplissage des fiches anciennes sans colonnes bilingues
UPDATE public.tombes
SET
  nom_fr = COALESCE(nom_fr, CASE WHEN nom !~ '[\u0600-\u06FF]' THEN nom ELSE NULL END),
  nom_ar = COALESCE(nom_ar, CASE WHEN nom ~ '[\u0600-\u06FF]' THEN nom ELSE NULL END),
  prenom_fr = COALESCE(prenom_fr, CASE WHEN prenom !~ '[\u0600-\u06FF]' THEN prenom ELSE NULL END),
  prenom_ar = COALESCE(prenom_ar, CASE WHEN prenom ~ '[\u0600-\u06FF]' THEN prenom ELSE NULL END),
  nom_conjoint_fr = COALESCE(nom_conjoint_fr, CASE WHEN nom_conjoint IS NOT NULL AND nom_conjoint !~ '[\u0600-\u06FF]' THEN nom_conjoint ELSE NULL END),
  nom_conjoint_ar = COALESCE(nom_conjoint_ar, CASE WHEN nom_conjoint IS NOT NULL AND nom_conjoint ~ '[\u0600-\u06FF]' THEN nom_conjoint ELSE NULL END),
  langue_reference = CASE
    WHEN langue_reference IN ('fr', 'ar') THEN langue_reference
    WHEN nom ~ '[\u0600-\u06FF]' THEN 'ar'
    ELSE 'fr'
  END
WHERE nom_fr IS NULL AND nom_ar IS NULL;

CREATE INDEX IF NOT EXISTS idx_tombes_carre ON public.tombes (carre);
CREATE INDEX IF NOT EXISTS idx_tombes_statut ON public.tombes (statut);
CREATE INDEX IF NOT EXISTS idx_tombes_date_ajout ON public.tombes (date_ajout DESC);

-- 2. Table des repères & allées praticables du cimetière (`landmarks`)
CREATE TABLE IF NOT EXISTS public.landmarks (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  description_fr TEXT DEFAULT '',
  description_ar TEXT DEFAULT '',
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  near_carre TEXT,
  est_praticable BOOLEAN NOT NULL DEFAULT TRUE
);

ALTER TABLE public.landmarks ADD COLUMN IF NOT EXISTS near_carre TEXT;
ALTER TABLE public.landmarks ADD COLUMN IF NOT EXISTS est_praticable BOOLEAN NOT NULL DEFAULT TRUE;

-- 3. Table des réclamations, signalements & demandes Loi n° 18-07 (`admin_messages`)
CREATE TABLE IF NOT EXISTS public.admin_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  motif TEXT NOT NULL,
  nom_demandeur TEXT NOT NULL,
  contact TEXT,
  tombe_id UUID,
  tombe_label TEXT,
  message TEXT NOT NULL,
  statut TEXT NOT NULL DEFAULT 'nouveau',
  date_creation TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_messages_date ON public.admin_messages (date_creation DESC);

-- 4. Corbeille 30 jours & historique de fusion (`trashed_tombes`)
CREATE TABLE IF NOT EXISTS public.trashed_tombes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tombe JSONB NOT NULL,
  deleted_by TEXT NOT NULL,
  reason TEXT NOT NULL,
  merged_into_id UUID,
  original_primary_snapshot JSONB,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_trashed_tombes_expires ON public.trashed_tombes (expires_at DESC);

-- 5. Journal d'audit administrateur (`admin_audit_logs`)
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action TEXT NOT NULL,
  summary TEXT NOT NULL,
  admin_email TEXT NOT NULL,
  target_id TEXT,
  target_label TEXT,
  is_loi_18_07 BOOLEAN NOT NULL DEFAULT FALSE,
  "timestamp" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.admin_audit_logs
  ALTER COLUMN target_id TYPE TEXT USING target_id::TEXT;

CREATE INDEX IF NOT EXISTS idx_admin_audit_timestamp ON public.admin_audit_logs ("timestamp" DESC);

-- 6. Liste des comptes Google administrateurs délégués (`admin_accounts`)
CREATE TABLE IF NOT EXISTS public.admin_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  nom TEXT,
  added_by TEXT,
  date_ajout TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Table des signalements & demandes de retrait (`signalements`)
CREATE TABLE IF NOT EXISTS public.signalements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tombe_id UUID,
  tombe_label TEXT,
  motif TEXT NOT NULL,
  commentaire TEXT,
  statut TEXT NOT NULL DEFAULT 'nouveau',
  date_creation TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_signalements_date ON public.signalements (date_creation DESC);

-- 8. Visibilité des cimetières (`cimetieres`)
CREATE TABLE IF NOT EXISTS public.cimetieres (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wilaya_code TEXT NOT NULL DEFAULT '31',
  nom_fr TEXT NOT NULL,
  nom_ar TEXT NOT NULL,
  commune_fr TEXT NOT NULL,
  commune_ar TEXT NOT NULL,
  superficie_hectares INTEGER,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  zoom_defaut INTEGER NOT NULL DEFAULT 17,
  actif BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.cimetieres ADD COLUMN IF NOT EXISTS actif BOOLEAN NOT NULL DEFAULT TRUE;

-- 9. Référentiel des wilayas (`wilayas`)
CREATE TABLE IF NOT EXISTS public.wilayas (
  code TEXT PRIMARY KEY,
  nom_fr TEXT NOT NULL,
  nom_ar TEXT NOT NULL
);

-- ============================================================================
-- 10. SÉCURISATION RLS & LOI N° 18-07 (Recommandé !)
-- L'application accède à Supabase exclusivement via le serveur Express
-- (`SUPABASE_SECRET_KEY` / rôle `service_role`).
-- Ce bloc interdit tout accès direct public (`anon` / `authenticated`) aux
-- réclamations privées, comptes admin, corbeille et registre complet.
-- ============================================================================
ALTER TABLE public.tombes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.landmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trashed_tombes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.signalements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cimetieres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wilayas ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.tombes FROM anon, authenticated;
REVOKE ALL ON TABLE public.landmarks FROM anon, authenticated;
REVOKE ALL ON TABLE public.admin_messages FROM anon, authenticated;
REVOKE ALL ON TABLE public.trashed_tombes FROM anon, authenticated;
REVOKE ALL ON TABLE public.admin_audit_logs FROM anon, authenticated;
REVOKE ALL ON TABLE public.admin_accounts FROM anon, authenticated;
REVOKE ALL ON TABLE public.signalements FROM anon, authenticated;
REVOKE ALL ON TABLE public.cimetieres FROM anon, authenticated;
REVOKE ALL ON TABLE public.wilayas FROM anon, authenticated;

GRANT ALL ON TABLE public.tombes TO service_role;
GRANT ALL ON TABLE public.landmarks TO service_role;
GRANT ALL ON TABLE public.admin_messages TO service_role;
GRANT ALL ON TABLE public.trashed_tombes TO service_role;
GRANT ALL ON TABLE public.admin_audit_logs TO service_role;
GRANT ALL ON TABLE public.admin_accounts TO service_role;
GRANT ALL ON TABLE public.signalements TO service_role;
GRANT ALL ON TABLE public.cimetieres TO service_role;
GRANT ALL ON TABLE public.wilayas TO service_role;

-- Recharge immédiate du cache PostgREST
NOTIFY pgrst, 'reload schema';
