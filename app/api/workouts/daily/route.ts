import { NextRequest, NextResponse } from 'next/server';
import { verifyBearerAuth } from '@/src/lib/firebase-admin';
import { updateDailyWorkoutDb } from '@/src/db/repositories';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import type { DailyWorkoutStatus, WorkoutDayPlan } from '@/lib/types';

const VALID_STATUSES: DailyWorkoutStatus[] = [
  'pendente',
  'em_andamento',
  'concluido',
  'parcial',
  'pulado',
];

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
    return NextResponse.json({ error: 'Dados do treino diário inválidos.' }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const dayIndex =
    input.dayIndex !== undefined ? Number(input.dayIndex) : undefined;
  const selectedDayIndex =
    input.selectedDayIndex !== undefined ? Number(input.selectedDayIndex) : undefined;
  const day = input.day as WorkoutDayPlan | undefined;
  const feedbackDiario =
    typeof input.feedbackDiario === 'string' ? input.feedbackDiario.slice(0, 600) : undefined;
  const status = input.status as DailyWorkoutStatus | undefined;

  if (
    dayIndex !== undefined &&
    (Number.isNaN(dayIndex) || dayIndex < 0 || dayIndex > 6)
  ) {
    return NextResponse.json({ error: 'dayIndex inválido.' }, { status: 400 });
  }

  if (
    selectedDayIndex !== undefined &&
    (Number.isNaN(selectedDayIndex) || selectedDayIndex < 0 || selectedDayIndex > 6)
  ) {
    return NextResponse.json({ error: 'selectedDayIndex inválido.' }, { status: 400 });
  }

  if (status !== undefined && !VALID_STATUSES.includes(status)) {
    return NextResponse.json({ error: 'Status diário inválido.' }, { status: 400 });
  }

  if (day && (typeof day.dayIndex !== 'number' || day.dayIndex < 0 || day.dayIndex > 6)) {
    return NextResponse.json({ error: 'Objeto day inválido.' }, { status: 400 });
  }

  try {
    await updateDailyWorkoutDb(decoded.uid, {
      dayIndex,
      selectedDayIndex,
      day,
      feedbackDiario,
      status,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Erro ao atualizar treino diário.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
