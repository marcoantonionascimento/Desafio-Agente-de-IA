export type WorkoutMode = 'academia' | 'casa';
export type PrimaryTrainingMode = 'casa' | 'academia' | 'hibrido';
export type WeightUnit = 'kg' | 'lbs';
export type TrainingGoal = 'hipertrofia' | 'emagrecimento' | 'condicionamento' | 'manutencao';
export type ExperienceLevel = 'iniciante' | 'intermediario' | 'avancado';
export type HomeEquipment = 'peso_corporal' | 'halteres' | 'elasticos' | 'barra_fixa';
export type ExerciseStatus = 'pendente' | 'concluido' | 'parcial' | 'pulado';
export type DailyWorkoutStatus =
  | 'pendente'
  | 'em_andamento'
  | 'concluido'
  | 'parcial'
  | 'pulado';
export type DayReplanContext = 'casa' | 'academia' | 'express_15min' | 'replan_skipped';

export type MuscleGroup =
  | 'Peito'
  | 'Costas'
  | 'Ombros'
  | 'Bíceps'
  | 'Tríceps'
  | 'Pernas'
  | 'Glúteos'
  | 'Core'
  | 'Cardio';

export interface ExerciseSet {
  id: string;
  weightKg: number;
  reps: number;
  completed: boolean;
  completedAt?: string;
}

export interface ExerciseItem {
  id: string;
  name: string;
  mode: WorkoutMode;
  muscleGroup: MuscleGroup;
  repsOrDuration: string;
  restSeconds: number;
  note: string;
  status: ExerciseStatus;
  sets: ExerciseSet[];
}

export interface WorkoutDayPlan {
  dayIndex: number; // 0 = Seg ... 6 = Dom
  shortDay: string;
  dayName: string;
  focusTitle: string;
  mode: WorkoutMode;
  status?: DailyWorkoutStatus;
  feedbackDiario?: string;
  estimatedMinutes: number;
  isRestDay?: boolean;
  isMinimumViable?: boolean;
  exercises: ExerciseItem[];
}

export interface WorkoutSessionLog {
  id: string;
  dateIso: string;
  dayIndex: number;
  dayName: string;
  focusTitle: string;
  mode: WorkoutMode;
  durationSeconds: number;
  totalVolumeKg: number;
  completedSets: number;
  totalSets: number;
  feedbackDiario?: string;
  minimumViableCompleted?: boolean;
}

export interface UserStreakInfo {
  currentStreak: number;
  longestStreak: number;
  lastCompletedDate: string | null;
}

export interface UserProfile {
  uid: string;
  name: string;
  goal: TrainingGoal;
  level: ExperienceLevel;
  primaryMode: PrimaryTrainingMode;
  homeEquipment: HomeEquipment[];
  maxSessionMinutes: number;
  trainingDays: number[]; // 0..6
  unit: WeightUnit;
  defaultRestSeconds: 45 | 60 | 90 | 120;
  soundEnabled: boolean;
  avatarUrl: string;
}

export interface RestTimerState {
  active: boolean;
  paused: boolean;
  remainingSeconds: number;
  totalSeconds: number;
  exerciseName: string | null;
  justFinished: boolean;
}

export interface PersonalRecord {
  exerciseName: string;
  muscleGroup: MuscleGroup;
  bestWeightKg: number;
  bestReps: number;
  bestSetVolumeKg: number;
}
