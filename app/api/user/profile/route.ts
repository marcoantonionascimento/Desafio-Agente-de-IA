import { NextRequest, NextResponse } from 'next/server';
import { verifyBearerAuth } from '@/src/lib/firebase-admin';
import { deleteUserProfileDb, updateUserProfileDb } from '@/src/db/repositories';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import type {
  ExperienceLevel,
  HomeEquipment,
  PrimaryTrainingMode,
  TrainingGoal,
  UserProfile,
  WeightUnit,
} from '@/lib/types';

const VALID_GOALS: TrainingGoal[] = [
  'hipertrofia',
  'emagrecimento',
  'condicionamento',
  'manutencao',
];
const VALID_LEVELS: ExperienceLevel[] = ['iniciante', 'intermediario', 'avancado'];
const VALID_MODES: PrimaryTrainingMode[] = ['casa', 'academia', 'hibrido'];
const VALID_EQUIPMENT: HomeEquipment[] = [
  'peso_corporal',
  'halteres',
  'elasticos',
  'barra_fixa',
];
const VALID_UNITS: WeightUnit[] = ['kg', 'lbs'];
const VALID_REST = [45, 60, 90, 120] as const;

export async function PUT(req: NextRequest) {
  let decoded;
  try {
    decoded = await verifyBearerAuth(req);
  } catch {
    return NextResponse.json({ error: 'Sessão inválida ou expirada.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Dados do perfil inválidos.' }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const partial: Partial<UserProfile> = {};

  if (typeof input.name === 'string') {
    const trimmed = input.name.trim().slice(0, 80);
    if (!trimmed) {
      return NextResponse.json({ error: 'Informe um nome válido.' }, { status: 400 });
    }
    partial.name = trimmed;
  }

  if (input.goal !== undefined) {
    if (!VALID_GOALS.includes(input.goal as TrainingGoal)) {
      return NextResponse.json({ error: 'Objetivo inválido.' }, { status: 400 });
    }
    partial.goal = input.goal as TrainingGoal;
  }

  if (input.level !== undefined) {
    if (!VALID_LEVELS.includes(input.level as ExperienceLevel)) {
      return NextResponse.json({ error: 'Nível inválido.' }, { status: 400 });
    }
    partial.level = input.level as ExperienceLevel;
  }

  const rawMode = input.primaryMode ?? input.preferredMode;
  if (rawMode !== undefined) {
    if (!VALID_MODES.includes(rawMode as PrimaryTrainingMode)) {
      return NextResponse.json({ error: 'Modo principal inválido.' }, { status: 400 });
    }
    partial.primaryMode = rawMode as PrimaryTrainingMode;
  }

  if (input.homeEquipment !== undefined) {
    if (!Array.isArray(input.homeEquipment)) {
      return NextResponse.json({ error: 'Lista de equipamentos inválida.' }, { status: 400 });
    }
    const filtered = Array.from(
      new Set(
        input.homeEquipment.filter((e): e is HomeEquipment =>
          VALID_EQUIPMENT.includes(e as HomeEquipment)
        )
      )
    );
    partial.homeEquipment = filtered.length > 0 ? filtered : ['peso_corporal'];
  }

  if (input.maxSessionMinutes !== undefined) {
    const mins = Number(input.maxSessionMinutes);
    if (Number.isNaN(mins) || mins < 15 || mins > 180) {
      return NextResponse.json(
        { error: 'Tempo por sessão deve estar entre 15 e 180 minutos.' },
        { status: 400 }
      );
    }
    partial.maxSessionMinutes = Math.round(mins);
  }

  if (input.trainingDays !== undefined) {
    if (!Array.isArray(input.trainingDays)) {
      return NextResponse.json({ error: 'Dias da semana inválidos.' }, { status: 400 });
    }
    const days = Array.from(
      new Set(
        input.trainingDays.filter(
          (d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6
        )
      )
    ).sort((a, b) => a - b);
    if (days.length === 0) {
      return NextResponse.json(
        { error: 'Selecione pelo menos um dia de treino na semana.' },
        { status: 400 }
      );
    }
    partial.trainingDays = days;
  }

  if (input.unit !== undefined) {
    if (!VALID_UNITS.includes(input.unit as WeightUnit)) {
      return NextResponse.json({ error: 'Unidade inválida.' }, { status: 400 });
    }
    partial.unit = input.unit as WeightUnit;
  }

  if (input.defaultRestSeconds !== undefined) {
    const rest = Number(input.defaultRestSeconds);
    if (!VALID_REST.includes(rest as (typeof VALID_REST)[number])) {
      return NextResponse.json({ error: 'Descanso padrão inválido.' }, { status: 400 });
    }
    partial.defaultRestSeconds = rest as 45 | 60 | 90 | 120;
  }

  if (input.soundEnabled !== undefined) {
    partial.soundEnabled = Boolean(input.soundEnabled);
  }

  if (typeof input.avatarUrl === 'string' && input.avatarUrl.startsWith('/')) {
    partial.avatarUrl = input.avatarUrl.slice(0, 200);
  }

  try {
    const updated = await updateUserProfileDb(decoded.uid, partial);
    return NextResponse.json({ profile: updated });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Erro ao atualizar perfil no banco.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  let decoded;
  try {
    decoded = await verifyBearerAuth(req);
  } catch {
    return NextResponse.json({ error: 'Sessão inválida ou expirada.' }, { status: 401 });
  }

  try {
    await deleteUserProfileDb(decoded.uid);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Erro ao excluir dados no banco.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
