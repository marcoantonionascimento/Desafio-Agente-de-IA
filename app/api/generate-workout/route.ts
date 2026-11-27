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
  ExperienceLevel,
  HomeEquipment,
  MuscleGroup,
  PrimaryTrainingMode,
  TrainingGoal,
  WorkoutDayPlan,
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

const DAY_NAMES = [
  { shortDay: 'Seg', dayName: 'Segunda-feira' },
  { shortDay: 'Ter', dayName: 'Terça-feira' },
  { shortDay: 'Qua', dayName: 'Quarta-feira' },
  { shortDay: 'Qui', dayName: 'Quinta-feira' },
  { shortDay: 'Sex', dayName: 'Sexta-feira' },
  { shortDay: 'Sáb', dayName: 'Sábado' },
  { shortDay: 'Dom', dayName: 'Domingo' },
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

interface GeneratedExerciseRaw {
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

interface GeneratedDayRaw {
  dayIndex: number;
  focusTitle: string;
  mode: 'casa' | 'academia';
  estimatedMinutes: number;
  isRestDay: boolean;
  exercises: GeneratedExerciseRaw[];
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
    return NextResponse.json({ error: 'Dados do perfil inválidos.' }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const goal = input.goal as TrainingGoal;
  const level = input.level as ExperienceLevel;
  const primaryMode = (input.primaryMode ?? input.preferredMode) as PrimaryTrainingMode;
  const homeEquipment = Array.isArray(input.homeEquipment)
    ? input.homeEquipment.filter((e): e is HomeEquipment =>
        VALID_EQUIPMENT.includes(e as HomeEquipment)
      )
    : [];
  const maxSessionMinutes = Number(input.maxSessionMinutes);
  const trainingDays = Array.isArray(input.trainingDays)
    ? Array.from(
        new Set(
          input.trainingDays.filter(
            (d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6
          )
        )
      ).sort((a, b) => a - b)
    : [];

  if (
    !VALID_GOALS.includes(goal) ||
    !VALID_LEVELS.includes(level) ||
    !VALID_MODES.includes(primaryMode) ||
    Number.isNaN(maxSessionMinutes) ||
    maxSessionMinutes < 15 ||
    maxSessionMinutes > 180 ||
    trainingDays.length === 0
  ) {
    return NextResponse.json(
      { error: 'Verifique os campos do perfil (objetivo, nível, modo, duração e dias).' },
      { status: 400 }
    );
  }

  const equipmentLabelList =
    homeEquipment.length > 0 ? homeEquipment.join(', ') : 'peso_corporal';

  try {
    const ai = getGeminiClient();

    const prompt = `Crie uma rotina semanal estruturada de 7 dias (dayIndex 0=Segunda até 6=Domingo) em Português (BR) para este perfil:
- Objetivo: ${goal}
- Nível: ${level}
- Modo principal: ${primaryMode}
- Equipamentos disponíveis em casa: ${equipmentLabelList}
- Tempo máximo por sessão: ${maxSessionMinutes} minutos
- Dias da semana ativos para treino (0=Seg..6=Dom): ${trainingDays.join(', ')}

Regras obrigatórias:
1. Retorne exatamente 7 objetos em "days" (dayIndex 0 a 6).
2. Nos dias incluídos em trainingDays, crie sessões de treino completas respeitando o limite de ${maxSessionMinutes} minutos. Alterne treinos de força e sessões de cardio/condicionamento quando aplicável ao objetivo "${goal}".
3. Se primaryMode for "hibrido", alterne dias de "academia" e dias de "casa". Se for "casa", todos os exercícios devem usar apenas os equipamentos disponíveis em casa (${equipmentLabelList}). Se for "academia", priorize equipamentos de academia.
4. Nos dias NÃO incluídos em trainingDays, marque isRestDay=true e forneça 1 ou 2 opções leves de recuperação ativa/mobilidade (10-15 min) em modo "casa".
5. Para cada exercício informe: name, mode ("casa" ou "academia"), setsCount (1 a 5), repsOrDuration (ex: "10 reps", "45 seg", "20 min"), repsNumeric (número inteiro de reps ou minutos), suggestedWeightKg (0 para peso corporal), restSeconds (45, 60, 90 ou 120), muscleGroup (um de: Peito, Costas, Ombros, Bíceps, Tríceps, Pernas, Glúteos, Core, Cardio) e note (dica técnica objetiva de 1 frase).`;

    const response = await generateContentWithRetry(ai, {
      contents: prompt,
      config: {
        systemInstruction:
          'Você é um treinador de força e condicionamento híbrido brasileiro. Responda estritamente no schema JSON solicitado, com nomes de exercícios claros e seguros em Português do Brasil.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            days: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  dayIndex: { type: Type.INTEGER },
                  focusTitle: { type: Type.STRING },
                  mode: { type: Type.STRING, enum: ['casa', 'academia'] },
                  estimatedMinutes: { type: Type.INTEGER },
                  isRestDay: { type: Type.BOOLEAN },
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
                  'exercises',
                ],
              },
            },
          },
          required: ['days'],
        },
      },
    });

    const rawText = (response.text ?? '')
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(rawText) as { days?: GeneratedDayRaw[] };
    if (!parsed.days || !Array.isArray(parsed.days) || parsed.days.length === 0) {
      return NextResponse.json(
        { error: 'O modelo não retornou dias válidos para a rotina.' },
        { status: 502 }
      );
    }

    const mappedDays: WorkoutDayPlan[] = DAY_NAMES.map((meta, idx) => {
      const aiDay = parsed.days?.find((d) => d.dayIndex === idx) ?? parsed.days?.[idx];
      const dayMode: 'casa' | 'academia' =
        aiDay?.mode === 'casa' || aiDay?.mode === 'academia'
          ? aiDay.mode
          : primaryMode === 'casa'
          ? 'casa'
          : 'academia';

      const exercises = (aiDay?.exercises ?? []).slice(0, 8).map((ex, exIdx) => {
        const setsCount = Math.max(1, Math.min(6, Math.round(ex.setsCount || 3)));
        const repsNum = Math.max(1, Math.min(120, Math.round(ex.repsNumeric || 10)));
        const weightKg = Math.max(0, Math.min(400, Number(ex.suggestedWeightKg || 0)));
        const restSeconds = [45, 60, 90, 120].includes(Number(ex.restSeconds))
          ? Number(ex.restSeconds)
          : 60;
        const exMode: 'casa' | 'academia' =
          ex.mode === 'casa' || ex.mode === 'academia' ? ex.mode : dayMode;

        return {
          id: `gen-${idx}-${exIdx}-${Date.now()}`,
          name: String(ex.name || 'Exercício').slice(0, 100),
          mode: exMode,
          muscleGroup: normalizeMuscleGroup(String(ex.muscleGroup || 'Core')),
          repsOrDuration: String(ex.repsOrDuration || `${repsNum} reps`).slice(0, 40),
          restSeconds,
          note: String(ex.note || 'Execução controlada e postura estável.').slice(0, 220),
          status: 'pendente' as const,
          sets: Array.from({ length: setsCount }, (_, setIdx) => ({
            id: `s-${idx}-${exIdx}-${setIdx}-${Date.now()}`,
            weightKg,
            reps: repsNum,
            completed: false,
          })),
        };
      });

      return {
        dayIndex: idx,
        shortDay: meta.shortDay,
        dayName: meta.dayName,
        focusTitle: String(aiDay?.focusTitle || (aiDay?.isRestDay ? 'Recuperação Ativa' : 'Treino Híbrido')).slice(0, 120),
        mode: dayMode,
        status: 'pendente' as const,
        feedbackDiario: '',
        estimatedMinutes: Math.max(
          10,
          Math.min(maxSessionMinutes, Math.round(aiDay?.estimatedMinutes || maxSessionMinutes))
        ),
        isRestDay: Boolean(aiDay?.isRestDay),
        exercises,
      };
    });

    const summary = 'Rotina semanal personalizada gerada pela IA com base no seu perfil.';
    const firstActiveDay = trainingDays[0] ?? 0;
    try {
      await saveGeneratedOrReplannedPlanDb(uid, mappedDays, summary, firstActiveDay, goal);
    } catch (dbError) {
      const dbMessage =
        dbError instanceof Error
          ? dbError.message
          : 'Erro ao salvar rotina gerada no banco de dados.';
      return NextResponse.json({ error: dbMessage }, { status: 500 });
    }

    return NextResponse.json({ days: mappedDays, summary, selectedDayIndex: firstActiveDay });
  } catch (error) {
    const formatted = formatGeminiHttpError(error);
    return NextResponse.json(
      { error: formatted.message },
      { status: formatted.status }
    );
  }
}
