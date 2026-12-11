-- =============================================================================
-- OSEF-RDC — Schéma PostgreSQL pour Supabase + Politiques Row Level Security
-- Inclut la base institutionnelle (Phase 1) et les tables préparatoires ERP (Phase 2)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Stockage unifié d'état applicatif (utilisé directement par server.ts lorsque
--    SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont configurés)
CREATE TABLE IF NOT EXISTS public.osef_app_state (
  id TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.osef_app_state ENABLE ROW LEVEL SECURITY;

-- Accès strictement réservé au rôle de service côté serveur (aucun accès anonyme direct)
DROP POLICY IF EXISTS "Service role only on osef_app_state" ON public.osef_app_state;
CREATE POLICY "Service role only on osef_app_state"
  ON public.osef_app_state
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

-- 2. Tables relationnelles normalisées pour exploitation SQL & Supabase Auth directe
CREATE TABLE IF NOT EXISTS public.admin_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'admin', 'comm_manager', 'editor')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  organization TEXT,
  request_type TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'nouveau',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  full_name TEXT,
  consent BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'actif' CHECK (status IN ('actif', 'desinscrit')),
  unsubscribe_token TEXT NOT NULL UNIQUE,
  subscribed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  unsubscribed_at TIMESTAMPTZ
);

ALTER TABLE public.admin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

-- Politiques RLS : Lecture des messages & abonnés réservée aux administrateurs authentifiés
CREATE POLICY "Admins read contact_messages" ON public.contact_messages
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.admin_profiles ap
      WHERE ap.id = auth.uid() AND ap.active = TRUE
        AND ap.role IN ('super_admin', 'admin', 'comm_manager')
    )
  );

CREATE POLICY "Public insert contact_messages" ON public.contact_messages
  FOR INSERT WITH CHECK (TRUE);

-- =============================================================================
-- PHASE 2 — ARCHITECTURE ERP INSTITUTIONNEL (TABLES PRÉPARATOIRES)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.erp_staff_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  matricule TEXT UNIQUE,
  full_name TEXT NOT NULL,
  position_title TEXT NOT NULL,
  province TEXT NOT NULL DEFAULT 'Sud-Kivu',
  duty_station TEXT NOT NULL DEFAULT 'Uvira',
  contract_type TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.erp_org_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  parent_unit_id UUID REFERENCES public.erp_org_units(id) ON DELETE SET NULL,
  lead_staff_id UUID REFERENCES public.erp_staff_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.erp_meetings_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ,
  location TEXT,
  notes TEXT,
  created_by UUID REFERENCES public.admin_profiles(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.erp_project_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_slug TEXT NOT NULL,
  title TEXT NOT NULL,
  assigned_staff_id UUID REFERENCES public.erp_staff_profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
  due_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.erp_internal_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_type TEXT NOT NULL CHECK (period_type IN ('mensuel', 'trimestriel', 'annuel')),
  period_label TEXT NOT NULL,
  title TEXT NOT NULL,
  file_url TEXT,
  confidentiality_level TEXT NOT NULL DEFAULT 'interne',
  author_id UUID REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.erp_staff_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_org_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_meetings_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_project_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_internal_reports ENABLE ROW LEVEL SECURITY;
