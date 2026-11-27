import type {
  ExperienceLevel,
  HomeEquipment,
  PersonalRecord,
  PrimaryTrainingMode,
  TrainingGoal,
  WeightUnit,
  WorkoutDayPlan,
  WorkoutSessionLog,
} from './types';

const KG_TO_LBS = 2.2046226218;

export const GOAL_LABELS: Record<TrainingGoal, string> = {
  hipertrofia: 'Hipertrofia',
  emagrecimento: 'Emagrecimento',
  condicionamento: 'Condicionamento',
  manutencao: 'Manutenção',
};

export const LEVEL_LABELS: Record<ExperienceLevel, string> = {
  iniciante: 'Iniciante',
  intermediario: 'Intermediário',
  avancado: 'Avançado',
};

export const PRIMARY_MODE_LABELS: Record<PrimaryTrainingMode, string> = {
  casa: 'Casa',
  academia: 'Academia',
  hibrido: 'Híbrido',
};

export const EQUIPMENT_LABELS: Record<HomeEquipment, string> = {
  peso_corporal: 'Peso corporal',
  halteres: 'Halteres',
  elasticos: 'Elásticos',
  barra_fixa: 'Barra fixa',
};

export const WEEKDAY_LABELS = [
  { index: 0, short: 'Seg', full: 'Segunda-feira' },
  { index: 1, short: 'Ter', full: 'Terça-feira' },
  { index: 2, short: 'Qua', full: 'Quarta-feira' },
  { index: 3, short: 'Qui', full: 'Quinta-feira' },
  { index: 4, short: 'Sex', full: 'Sexta-feira' },
  { index: 5, short: 'Sáb', full: 'Sábado' },
  { index: 6, short: 'Dom', full: 'Domingo' },
] as const;

export function kgToDisplay(weightKg: number, unit: WeightUnit): number {
  if (weightKg <= 0) return 0;
  if (unit === 'kg') {
    return Math.round(weightKg * 10) / 10;
  }
  return Math.round(weightKg * KG_TO_LBS * 10) / 10;
}

export function displayToKg(displayWeight: number, unit: WeightUnit): number {
  if (Number.isNaN(displayWeight) || displayWeight <= 0) return 0;
  if (unit === 'kg') {
    return Math.round(displayWeight * 100) / 100;
  }
  return Math.round((displayWeight / KG_TO_LBS) * 100) / 100;
}

export function formatWeight(weightKg: number, unit: WeightUnit): string {
  if (weightKg <= 0) return 'Peso corporal';
  const val = kgToDisplay(weightKg, unit);
  const formatted = Number.isInteger(val) ? val.toString() : val.toFixed(1);
  return `${formatted} ${unit}`;
}

export function formatVolume(volumeKg: number, unit: WeightUnit): string {
  const val = unit === 'kg' ? volumeKg : volumeKg * KG_TO_LBS;
  if (val >= 1000) {
    return `${(val / 1000).toFixed(2).replace('.', ',')} t`;
  }
  return `${Math.round(val).toLocaleString('pt-BR')} ${unit}`;
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationMinutes(durationSeconds: number): string {
  const mins = Math.max(1, Math.round(durationSeconds / 60));
  return `${mins} min`;
}

export function formatRelativeDatePt(dateIso: string): string {
  const d = new Date(dateIso);
  if (Number.isNaN(d.getTime())) return 'Recente';
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
  });
}

export function computePersonalRecords(days: WorkoutDayPlan[]): PersonalRecord[] {
  const map = new Map<string, PersonalRecord>();

  for (const day of days) {
    for (const ex of day.exercises) {
      for (const set of ex.sets) {
        if (!set.completed || set.weightKg <= 0) continue;
        const setVolume = set.weightKg * set.reps;
        const existing = map.get(ex.name);
        if (
          !existing ||
          set.weightKg > existing.bestWeightKg ||
          (set.weightKg === existing.bestWeightKg && set.reps > existing.bestReps)
        ) {
          map.set(ex.name, {
            exerciseName: ex.name,
            muscleGroup: ex.muscleGroup,
            bestWeightKg: set.weightKg,
            bestReps: set.reps,
            bestSetVolumeKg: Math.max(existing?.bestSetVolumeKg ?? 0, setVolume),
          });
        }
      }
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.bestWeightKg - a.bestWeightKg)
    .slice(0, 6);
}

export function computeWeeklyCompletedDays(sessions: WorkoutSessionLog[]): number {
  const uniqueDays = new Set<number>();
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  for (const session of sessions) {
    const dt = new Date(session.dateIso);
    if (dt >= sevenDaysAgo) {
      uniqueDays.add(session.dayIndex);
    }
  }
  return uniqueDays.size;
}

export function computeCurrentStreak(sessions: WorkoutSessionLog[]): number {
  if (sessions.length === 0) return 0;
  const uniqueDates = Array.from(
    new Set(
      sessions.map((s) => {
        const d = new Date(s.dateIso);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
      })
    )
  ).sort((a, b) => (a > b ? -1 : 1));

  return uniqueDates.length;
}
