import { NextRequest, NextResponse } from 'next/server';
import { verifyBearerAuth } from '@/src/lib/firebase-admin';
import { completeDailyWorkoutDb } from '@/src/db/repositories';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import type { WorkoutDayPlan } from '@/lib/types';

export async function POST(req: NextRequest) {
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
    return NextResponse.json({ error: 'Dados da sessão inválidos.' }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const day = input.day as WorkoutDayPlan | undefined;
  const durationSeconds = Number(input.durationSeconds ?? 600);
  const feedbackDiario =
    typeof input.feedbackDiario === 'string' ? input.feedbackDiario.slice(0, 600) : undefined;

  if (
    !day ||
    typeof day.dayIndex !== 'number' ||
    day.dayIndex < 0 ||
    day.dayIndex > 6 ||
    !Array.isArray(day.exercises)
  ) {
    return NextResponse.json({ error: 'Dia de treino inválido.' }, { status: 400 });
  }

  try {
    const result = await completeDailyWorkoutDb(decoded.uid, {
      day,
      durationSeconds: Number.isNaN(durationSeconds) ? 600 : durationSeconds,
      feedbackDiario,
    });
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Erro ao concluir treino do dia.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
