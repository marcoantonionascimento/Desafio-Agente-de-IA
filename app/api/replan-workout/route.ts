import { Type } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import {
  formatGeminiHttpError,
  generateContentWithRetry,
  getGeminiClient,
  verifyFirebaseBearerToken,
} from '@/lib/server-gemini';
import { saveGeneratedOrReplannedPlanDb } from '@/src/db/repositories';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

import type {
  DayReplanContext,
  MuscleGroup,
  WorkoutDayPlan,
} from '@/lib/types';

const VALID_CONTEXTS: DayReplanContext[] = [
  'casa',
  'academia',
  'express_15min',
  'replan_skipped',
];

const VALID_MUSCLE_GROUPS: MuscleGroup[] = [
  'Peito',
  'Costas',
  'Ombros',
  'Bíceps',
  'Tríceps',
  'Pernas',
  'Glúteos',
  'Core',
  'Cardio',
];

interface ReplanExerciseRaw {
  name: string;
  mode: 'casa' | 'academia';
  setsCount: number;
  repsOrDuration: string;
  repsNumeric: number;
  suggestedWeightKg: number;
  restSeconds: number;
  muscleGroup: string;
  note: string;
}

interface ReplanDayRaw {
  dayIndex: number;
  focusTitle: string;
  mode: 'casa' | 'academia';
  estimatedMinutes: number;
  isRestDay: boolean;
  isMinimumViable: boolean;
  exercises: ReplanExerciseRaw[];
}

function normalizeMuscleGroup(raw: string): MuscleGroup {
  const found = VALID_MUSCLE_GROUPS.find(
    (g) => g.toLowerCase() === raw.trim().toLowerCase()
  );
  return found ?? 'Core';
}

export async function POST(req: NextRequest) {
  let uid: string;
  try {
    uid = await verifyFirebaseBearerToken(req);
  } catch {
    return NextResponse.json({ error: 'Sessão inválida ou expirada.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Corpo JSON inválido.' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Dados de replanejamento inválidos.' }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const profile = input.profile as Record<string, unknown> | undefined;
  const currentDayIndex = Number(input.currentDayIndex);
  const dayContext = input.dayContext as DayReplanContext;
  const currentDays = input.days as WorkoutDayPlan[] | undefined;

  if (
    !profile ||
    Number.isNaN(currentDayIndex) ||
    currentDayIndex < 0 ||
    currentDayIndex > 6 ||
    !VALID_CONTEXTS.includes(dayContext) ||
    !Array.isArray(currentDays) ||
    currentDays.length === 0
  ) {
    return NextResponse.json(
      { error: 'Parâmetros inválidos para replanejamento do treino.' },
      { status: 400 }
    );
  }

  const currentDay = currentDays.find((d) => d.dayIndex === currentDayIndex) ?? currentDays[0];
  const preservedExercises = currentDay.exercises.filter(
    (ex) => ex.status === 'concluido' || ex.status === 'parcial'
  );
  const exerciseStatusSummary = currentDay.exercises.map((ex) => ({
    name: ex.name,
    muscleGroup: ex.muscleGroup,
    status: ex.status,
    mode: ex.mode,
  }));

  const remainingDaysSummary = currentDays
    .filter((d) => d.dayIndex > currentDayIndex)
    .map((d) => ({
      dayIndex: d.dayIndex,
      dayName: d.dayName,
      focusTitle: d.focusTitle,
      mode: d.mode,
      estimatedMinutes: d.estimatedMinutes,
      exercises: d.exercises.map((e) => `${e.name} (${e.muscleGroup})`),
    }));

  const contextDescriptions: Record<DayReplanContext, string> = {
    casa: 'Hoje o usuário vai treinar em CASA ("Hoje vou treinar em Casa"). Adapte os exercícios ainda pendentes/pulados do dia atual para equivalentes usando peso corporal, cardio e os equipamentos disponíveis em casa.',
    academia: 'Hoje o usuário vai à ACADEMIA ("Hoje vou à Academia"). Adapte os exercícios pendentes do dia atual para equipamentos e máquinas/barras de academia.',
    express_15min: 'Hoje o usuário tem APENAS 15 MINUTOS ("Só tenho 15 min hoje"). Crie uma sessão express de alta eficiência (12 a 15 minutos, 2 a 3 movimentos-chave ou cardio metabólico) garantindo uma opção mínima viável para manter a sequência (streak) ativa sem punição.',
    replan_skipped: 'O usuário marcou exercícios como Pulado ou Parcial e solicitou replanejamento inteligente para os dias restantes da semana.',
  };

  try {
    const ai = getGeminiClient();

    const prompt = `Replaneje o treino de hoje (dayIndex ${currentDayIndex} - ${currentDay.dayName}) e os dias restantes da semana (dayIndex > ${currentDayIndex}) com base nas seguintes informações:

Perfil do usuário:
- Objetivo: ${String(profile.goal ?? 'hipertrofia')}
- Nível: ${String(profile.level ?? 'intermediario')}
- Modo principal: ${String(profile.primaryMode ?? 'hibrido')}
- Equipamentos em casa: ${Array.isArray(profile.homeEquipment) ? profile.homeEquipment.join(', ') : 'peso_corporal'}
- Tempo máximo padrão por sessão: ${Number(profile.maxSessionMinutes ?? 50)} min

Contexto escolhido agora: ${contextDescriptions[dayContext]}

Status atual dos exercícios de hoje (${currentDay.focusTitle}):
${JSON.stringify(exerciseStatusSummary)}

Dias restantes atuais da semana:
${JSON.stringify(remainingDaysSummary)}

REGRAS CRÍTICAS E OBRIGATÓRIAS:
1. Se o usuário pulou exercícios ou trocou academia por casa, adapte os movimentos para equivalentes com peso corporal, equipamentos de casa disponíveis ou cardio.
2. NUNCA acumule dois treinos inteiros no mesmo dia. Se houver volume importante pendente de hoje, redistribua de forma leve e equilibrada nos dias restantes sem ultrapassar o tempo máximo por sessão.
3. SEMPRE garanta uma opção mínima viável (isMinimumViable=true quando for sessão curta/adaptada de 10-15 min) para manter a sequência (streak) ativa sem punição ao usuário.
4. Para today (dayIndex ${currentDayIndex}), retorne apenas os NOVOS exercícios adaptados para substituir os pendentes/pulados (ou a sessão express completa se não houver concluídos). Não duplique os que já estão 'concluido'.
5. Retorne em "replanSummary" um resumo curto, motivador e direto em Português (1 a 2 frases) explicando o ajuste feito.`;

    const response = await generateContentWithRetry(ai, {
      contents: prompt,
      config: {
        systemInstruction:
          'Você é o treinador adaptativo do aplicativo Vigor. Reformule treinos híbridos respeitando estritamente o tempo do usuário, equipamentos disponíveis e proteção de streak sem sobrecarga.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            replanSummary: { type: Type.STRING },
            updatedDays: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  dayIndex: { type: Type.INTEGER },
                  focusTitle: { type: Type.STRING },
                  mode: { type: Type.STRING, enum: ['casa', 'academia'] },
                  estimatedMinutes: { type: Type.INTEGER },
                  isRestDay: { type: Type.BOOLEAN },
                  isMinimumViable: { type: Type.BOOLEAN },
                  exercises: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        mode: { type: Type.STRING, enum: ['casa', 'academia'] },
                        setsCount: { type: Type.INTEGER },
                        repsOrDuration: { type: Type.STRING },
                        repsNumeric: { type: Type.INTEGER },
                        suggestedWeightKg: { type: Type.NUMBER },
                        restSeconds: { type: Type.INTEGER },
                        muscleGroup: {
                          type: Type.STRING,
                          enum: VALID_MUSCLE_GROUPS,
                        },
                        note: { type: Type.STRING },
                      },
                      required: [
                        'name',
                        'mode',
                        'setsCount',
                        'repsOrDuration',
                        'repsNumeric',
                        'suggestedWeightKg',
                        'restSeconds',
                        'muscleGroup',
                        'note',
                      ],
                    },
                  },
                },
                required: [
                  'dayIndex',
                  'focusTitle',
                  'mode',
                  'estimatedMinutes',
                  'isRestDay',
                  'isMinimumViable',
                  'exercises',
                ],
              },
            },
          },
          required: ['replanSummary', 'updatedDays'],
        },
      },
    });

    const rawText = (response.text ?? '')
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(rawText) as {
      replanSummary?: string;
      updatedDays?: ReplanDayRaw[];
    };

    if (!parsed.updatedDays || !Array.isArray(parsed.updatedDays)) {
      return NextResponse.json(
        { error: 'O modelo não retornou o replanejamento estruturado.' },
        { status: 502 }
      );
    }

    const updatedDays: WorkoutDayPlan[] = currentDays.map((existingDay) => {
      if (existingDay.dayIndex < currentDayIndex) {
        return existingDay;
      }

      const aiUpdated = parsed.updatedDays?.find(
        (d) => d.dayIndex === existingDay.dayIndex
      );
      if (!aiUpdated) return existingDay;

      const dayMode: 'casa' | 'academia' =
        dayContext === 'casa' && existingDay.dayIndex === currentDayIndex
          ? 'casa'
          : dayContext === 'academia' && existingDay.dayIndex === currentDayIndex
          ? 'academia'
          : aiUpdated.mode === 'casa' || aiUpdated.mode === 'academia'
          ? aiUpdated.mode
          : existingDay.mode;

      const mappedNewExercises = (aiUpdated.exercises ?? [])
        .slice(0, 6)
        .map((ex, idx) => {
          const setsCount = Math.max(1, Math.min(5, Math.round(ex.setsCount || 3)));
          const repsNum = Math.max(1, Math.min(120, Math.round(ex.repsNumeric || 10)));
          const weightKg = Math.max(0, Math.min(400, Number(ex.suggestedWeightKg || 0)));
          const restSeconds = [45, 60, 90, 120].includes(Number(ex.restSeconds))
            ? Number(ex.restSeconds)
            : 60;
          const exMode: 'casa' | 'academia' =
            ex.mode === 'casa' || ex.mode === 'academia' ? ex.mode : dayMode;

          return {
            id: `replan-${existingDay.dayIndex}-${idx}-${Date.now()}`,
            name: String(ex.name || 'Exercício adaptado').slice(0, 100),
            mode: exMode,
            muscleGroup: normalizeMuscleGroup(String(ex.muscleGroup || 'Core')),
            repsOrDuration: String(ex.repsOrDuration || `${repsNum} reps`).slice(0, 40),
            restSeconds,
            note: String(ex.note || 'Adaptação mantendo foco no movimento.').slice(0, 220),
            status: 'pendente' as const,
            sets: Array.from({ length: setsCount }, (_, setIdx) => ({
              id: `rs-${existingDay.dayIndex}-${idx}-${setIdx}-${Date.now()}`,
              weightKg,
              reps: repsNum,
              completed: false,
            })),
          };
        });

      const finalExercises =
        existingDay.dayIndex === currentDayIndex
          ? [...preservedExercises, ...mappedNewExercises]
          : mappedNewExercises;

      return {
        ...existingDay,
        focusTitle: String(aiUpdated.focusTitle || existingDay.focusTitle).slice(0, 120),
        mode: dayMode,
        status: existingDay.status ?? 'pendente',
        feedbackDiario: existingDay.feedbackDiario ?? '',
        estimatedMinutes:
          dayContext === 'express_15min' && existingDay.dayIndex === currentDayIndex
            ? 15
            : Math.max(10, Math.min(180, Math.round(aiUpdated.estimatedMinutes || existingDay.estimatedMinutes))),
        isRestDay: Boolean(aiUpdated.isRestDay),
        isMinimumViable: Boolean(aiUpdated.isMinimumViable || dayContext === 'express_15min'),
        exercises: finalExercises.length > 0 ? finalExercises : existingDay.exercises,
      };
    });

    const summary = String(
      parsed.replanSummary ||
        'Treino adaptado para o seu contexto de hoje mantendo a consistência semanal.'
    ).slice(0, 500);

    try {
      await saveGeneratedOrReplannedPlanDb(uid, updatedDays, summary, currentDayIndex);
    } catch (dbError) {
      const dbMessage =
        dbError instanceof Error
          ? dbError.message
          : 'Erro ao salvar rotina replanejada no banco de dados.';
      return NextResponse.json({ error: dbMessage }, { status: 500 });
    }

    return NextResponse.json({
      replanSummary: summary,
      updatedDays,
    });
  } catch (error) {
    const formatted = formatGeminiHttpError(error);
    return NextResponse.json(
      { error: formatted.message },
      { status: formatted.status }
    );
  }
}
