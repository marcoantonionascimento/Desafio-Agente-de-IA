-- Migration: 0001_vigor_schema_rls.sql
-- Descrição: Cria as tabelas user_profiles, workout_plans, daily_workouts, user_streaks e workout_sessions
-- com políticas completas de Row Level Security (RLS) por usuário autenticado.

BEGIN;

-- 1. Tabela de Perfis de Usuário (user_profiles)
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  goal TEXT NOT NULL DEFAULT 'hipertrofia'
    CHECK (goal IN ('hipertrofia', 'emagrecimento', 'condicionamento', 'manutencao')),
  level TEXT NOT NULL DEFAULT 'intermediario'
    CHECK (level IN ('iniciante', 'intermediario', 'avancado')),
  preferred_mode TEXT NOT NULL DEFAULT 'hibrido'
    CHECK (preferred_mode IN ('casa', 'academia', 'hibrido')),
  home_equipment JSONB NOT NULL DEFAULT '["peso_corporal", "halteres"]'::jsonb,
  max_session_minutes INTEGER NOT NULL DEFAULT 50
    CHECK (max_session_minutes BETWEEN 15 AND 180),
  training_days JSONB NOT NULL DEFAULT '[0, 1, 2, 3, 4]'::jsonb,
  unit TEXT NOT NULL DEFAULT 'kg' CHECK (unit IN ('kg', 'lbs')),
  default_rest_seconds INTEGER NOT NULL DEFAULT 90
    CHECK (default_rest_seconds IN (45, 60, 90, 120)),
  sound_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  avatar_url TEXT NOT NULL DEFAULT '/images/vigor_athlete_avatar.jpg',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tabela de Planos Semanais (workout_plans)
CREATE TABLE IF NOT EXISTS public.workout_plans (
  id SERIAL PRIMARY KEY,
  user_uid TEXT NOT NULL REFERENCES public.user_profiles(uid) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Rotina Semanal Híbrida',
  goal_snapshot TEXT NOT NULL DEFAULT 'hipertrofia',
  selected_day_index INTEGER NOT NULL DEFAULT 0 CHECK (selected_day_index BETWEEN 0 AND 6),
  last_replan_summary TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabela de Treinos Diários (daily_workouts)
CREATE TABLE IF NOT EXISTS public.daily_workouts (
  id SERIAL PRIMARY KEY,
  plan_id INTEGER NOT NULL REFERENCES public.workout_plans(id) ON DELETE CASCADE,
  user_uid TEXT NOT NULL REFERENCES public.user_profiles(uid) ON DELETE CASCADE,
  day_index INTEGER NOT NULL CHECK (day_index BETWEEN 0 AND 6),
  short_day TEXT NOT NULL,
  day_name TEXT NOT NULL,
  focus_title TEXT NOT NULL,
  ambiente TEXT NOT NULL DEFAULT 'academia' CHECK (ambiente IN ('casa', 'academia')),
  status TEXT NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('pendente', 'em_andamento', 'concluido', 'parcial', 'pulado')),
  estimated_minutes INTEGER NOT NULL DEFAULT 45,
  is_rest_day BOOLEAN NOT NULL DEFAULT FALSE,
  is_minimum_viable BOOLEAN NOT NULL DEFAULT FALSE,
  exercises JSONB NOT NULL DEFAULT '[]'::jsonb,
  feedback_diario TEXT NOT NULL DEFAULT '',
  completed_sets INTEGER NOT NULL DEFAULT 0,
  total_sets INTEGER NOT NULL DEFAULT 0,
  total_volume_kg INTEGER NOT NULL DEFAULT 0,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (plan_id, day_index)
);

-- 4. Tabela de Sequências / Streaks (user_streaks)
CREATE TABLE IF NOT EXISTS public.user_streaks (
  id SERIAL PRIMARY KEY,
  user_uid TEXT NOT NULL UNIQUE REFERENCES public.user_profiles(uid) ON DELETE CASCADE,
  current_streak INTEGER NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
  longest_streak INTEGER NOT NULL DEFAULT 0 CHECK (longest_streak >= 0),
  last_completed_date DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Tabela de Histórico de Sessões (workout_sessions)
CREATE TABLE IF NOT EXISTS public.workout_sessions (
  id SERIAL PRIMARY KEY,
  user_uid TEXT NOT NULL REFERENCES public.user_profiles(uid) ON DELETE CASCADE,
  date_iso TEXT NOT NULL,
  day_index INTEGER NOT NULL CHECK (day_index BETWEEN 0 AND 6),
  day_name TEXT NOT NULL,
  focus_title TEXT NOT NULL,
  ambiente TEXT NOT NULL CHECK (ambiente IN ('casa', 'academia')),
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  total_volume_kg INTEGER NOT NULL DEFAULT 0,
  completed_sets INTEGER NOT NULL DEFAULT 0,
  total_sets INTEGER NOT NULL DEFAULT 0,
  feedback_diario TEXT NOT NULL DEFAULT '',
  minimum_viable_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices para consultas por usuário
CREATE INDEX IF NOT EXISTS idx_workout_plans_user_uid ON public.workout_plans(user_uid);
CREATE INDEX IF NOT EXISTS idx_daily_workouts_user_uid ON public.daily_workouts(user_uid);
CREATE INDEX IF NOT EXISTS idx_workout_sessions_user_uid ON public.workout_sessions(user_uid);

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- Garante que cada usuário acesse e modifique apenas seus próprios registros.
-- ============================================================

ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_workouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_streaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_sessions ENABLE ROW LEVEL SECURITY;

-- Políticas para user_profiles
CREATE POLICY "user_profiles_select_own"
  ON public.user_profiles FOR SELECT
  USING (auth.uid()::text = uid);

CREATE POLICY "user_profiles_insert_own"
  ON public.user_profiles FOR INSERT
  WITH CHECK (auth.uid()::text = uid);

CREATE POLICY "user_profiles_update_own"
  ON public.user_profiles FOR UPDATE
  USING (auth.uid()::text = uid)
  WITH CHECK (auth.uid()::text = uid);

CREATE POLICY "user_profiles_delete_own"
  ON public.user_profiles FOR DELETE
  USING (auth.uid()::text = uid);

-- Políticas para workout_plans
CREATE POLICY "workout_plans_select_own"
  ON public.workout_plans FOR SELECT
  USING (auth.uid()::text = user_uid);

CREATE POLICY "workout_plans_insert_own"
  ON public.workout_plans FOR INSERT
  WITH CHECK (auth.uid()::text = user_uid);

CREATE POLICY "workout_plans_update_own"
  ON public.workout_plans FOR UPDATE
  USING (auth.uid()::text = user_uid)
  WITH CHECK (auth.uid()::text = user_uid);

CREATE POLICY "workout_plans_delete_own"
  ON public.workout_plans FOR DELETE
  USING (auth.uid()::text = user_uid);

-- Políticas para daily_workouts
CREATE POLICY "daily_workouts_select_own"
  ON public.daily_workouts FOR SELECT
  USING (auth.uid()::text = user_uid);

CREATE POLICY "daily_workouts_insert_own"
  ON public.daily_workouts FOR INSERT
  WITH CHECK (
    auth.uid()::text = user_uid
    AND EXISTS (
      SELECT 1 FROM public.workout_plans p
      WHERE p.id = plan_id AND p.user_uid = auth.uid()::text
    )
  );

CREATE POLICY "daily_workouts_update_own"
  ON public.daily_workouts FOR UPDATE
  USING (auth.uid()::text = user_uid)
  WITH CHECK (auth.uid()::text = user_uid);

CREATE POLICY "daily_workouts_delete_own"
  ON public.daily_workouts FOR DELETE
  USING (auth.uid()::text = user_uid);

-- Políticas para user_streaks
CREATE POLICY "user_streaks_select_own"
  ON public.user_streaks FOR SELECT
  USING (auth.uid()::text = user_uid);

CREATE POLICY "user_streaks_insert_own"
  ON public.user_streaks FOR INSERT
  WITH CHECK (auth.uid()::text = user_uid);

CREATE POLICY "user_streaks_update_own"
  ON public.user_streaks FOR UPDATE
  USING (auth.uid()::text = user_uid)
  WITH CHECK (auth.uid()::text = user_uid);

CREATE POLICY "user_streaks_delete_own"
  ON public.user_streaks FOR DELETE
  USING (auth.uid()::text = user_uid);

-- Políticas para workout_sessions
CREATE POLICY "workout_sessions_select_own"
  ON public.workout_sessions FOR SELECT
  USING (auth.uid()::text = user_uid);

CREATE POLICY "workout_sessions_insert_own"
  ON public.workout_sessions FOR INSERT
  WITH CHECK (auth.uid()::text = user_uid);

CREATE POLICY "workout_sessions_delete_own"
  ON public.workout_sessions FOR DELETE
  USING (auth.uid()::text = user_uid);

COMMIT;
