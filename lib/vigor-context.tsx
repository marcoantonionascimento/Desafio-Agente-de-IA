'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as firebaseUpdateAuthProfile,
  type User,
} from 'firebase/auth';
import { auth, googleAuthProvider } from './firebase';
import { DEFAULT_WEEKLY_DAYS, createDefaultProfile } from './seed-data';
import {
  computePersonalRecords,
  computeWeeklyCompletedDays,
  displayToKg,
} from './units';
import type {
  DailyWorkoutStatus,
  DayReplanContext,
  ExerciseItem,
  ExerciseStatus,
  MuscleGroup,
  PersonalRecord,
  RestTimerState,
  UserProfile,
  UserStreakInfo,
  WorkoutDayPlan,
  WorkoutMode,
  WorkoutSessionLog,
} from './types';

export interface NewExerciseInput {
  name: string;
  muscleGroup: MuscleGroup;
  setsCount: number;
  weightDisplay: number;
  reps: number;
  restSeconds: number;
  note: string;
}

interface BootstrapResponse {
  profile: UserProfile;
  selectedDayIndex: number;
  lastReplanSummary: string | null;
  days: WorkoutDayPlan[];
  streak: UserStreakInfo;
  sessions: WorkoutSessionLog[];
}

interface VigorContextValue {
  authUser: User | null;
  authLoading: boolean;
  dataLoading: boolean;
  aiBusy: boolean;
  aiError: string | null;
  clearAiError: () => void;
  profile: UserProfile;
  days: WorkoutDayPlan[];
  sessions: WorkoutSessionLog[];
  selectedDayIndex: number;
  lastReplanSummary: string | null;
  timer: RestTimerState;
  personalRecords: PersonalRecord[];
  weeklyCompletedDays: number;
  streakCount: number;
  longestStreak: number;
  lastCompletedDate: string | null;
  lastCompletedSession: WorkoutSessionLog | null;
  dismissCompletionBanner: () => void;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  setSelectedDayIndex: (dayIndex: number) => void;
  setExerciseStatus: (dayIndex: number, exerciseId: string, status: ExerciseStatus) => void;
  updateDayFeedback: (dayIndex: number, feedback: string) => void;
  updateSetWeight: (
    dayIndex: number,
    exerciseId: string,
    setId: string,
    displayValue: number
  ) => void;
  updateSetReps: (
    dayIndex: number,
    exerciseId: string,
    setId: string,
    reps: number
  ) => void;
  toggleSetComplete: (dayIndex: number, exerciseId: string, setId: string) => void;
  addSet: (dayIndex: number, exerciseId: string) => void;
  removeSet: (dayIndex: number, exerciseId: string, setId: string) => void;
  addExercise: (dayIndex: number, mode: WorkoutMode, input: NewExerciseInput) => void;
  removeExercise: (dayIndex: number, exerciseId: string) => void;
  finishWorkoutDay: (
    dayIndex: number,
    feedbackOverride?: string
  ) => Promise<WorkoutSessionLog | null>;
  resetDayProgress: (dayIndex: number) => void;
  startRestTimer: (seconds: number, exerciseName?: string | null) => void;
  pauseResumeTimer: () => void;
  adjustTimer: (deltaSeconds: number) => void;
  skipTimer: () => void;
  updateUserProfile: (partial: Partial<UserProfile>) => Promise<void>;
  deleteProfileAndData: () => Promise<void>;
  generateAiRoutine: (overrideProfile?: UserProfile) => Promise<boolean>;
  replanWorkout: (dayContext: DayReplanContext) => Promise<boolean>;
}

const VigorContext = createContext<VigorContextValue | null>(null);

function playCompletionChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.3);
    });
  } catch {
    // Ignore audio context restrictions
  }
}

function parseApiResponse<T extends { error?: string; message?: string }>(
  res: Response
): Promise<{ ok: boolean; status: number; data: T | null; fallbackError: string }> {
  return res.text().then((rawText) => {
    const trimmed = rawText.trim();
    let parsed: T | null = null;
    if (trimmed) {
      try {
        parsed = JSON.parse(trimmed) as T;
      } catch {
        parsed = null;
      }
    }

    let endpoint = '';
    try {
      if (res.url) {
        endpoint = new URL(res.url).pathname;
      }
    } catch {
      endpoint = '';
    }
    const routeTag = endpoint ? ` em ${endpoint}` : '';

    if (!res.ok || !parsed) {
      console.error('[Vigor API]', res.status, endpoint, trimmed.slice(0, 500));
    }

    const plainExcerpt = trimmed
      ? trimmed
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 140)
      : '';

    let fallbackError = `Erro no servidor (${res.status})${routeTag}.`;
    if (res.status === 504 || res.status === 408) {
      fallbackError = `Tempo limite excedido (${res.status})${routeTag}. Tente novamente em alguns segundos.`;
    } else if (res.status === 502 || res.status === 503) {
      fallbackError = `Serviço temporariamente indisponível (${res.status})${routeTag}. Aguarde um instante e tente novamente.`;
    } else if (res.status === 500 && !parsed?.error && !parsed?.message) {
      fallbackError = plainExcerpt
        ? `Erro 500${routeTag}: ${plainExcerpt}`
        : `Erro 500${routeTag} (resposta vazia do servidor — confira os logs da função na Vercel).`;
    } else if (!parsed && res.ok) {
      fallbackError = `Resposta vazia ou inválida do servidor${routeTag}.`;
    }

    return {
      ok: res.ok && parsed !== null,
      status: res.status,
      data: parsed,
      fallbackError: parsed?.error || parsed?.message || fallbackError,
    };
  });
}

export function VigorProvider({ children }: { children: React.ReactNode }) {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile>(() => createDefaultProfile('guest'));
  const [days, setDays] = useState<WorkoutDayPlan[]>(DEFAULT_WEEKLY_DAYS);
  const [sessions, setSessions] = useState<WorkoutSessionLog[]>([]);
  const [selectedDayIndex, setSelectedDayIndexState] = useState<number>(0);
  const [lastReplanSummary, setLastReplanSummary] = useState<string | null>(null);
  const [streakInfo, setStreakInfo] = useState<UserStreakInfo>({
    currentStreak: 0,
    longestStreak: 0,
    lastCompletedDate: null,
  });
  const [lastCompletedSession, setLastCompletedSession] = useState<WorkoutSessionLog | null>(null);

  const sessionStartRef = useRef<number>(Date.now());
  const dailySyncTimerRef = useRef<number | null>(null);

  const [timer, setTimer] = useState<RestTimerState>({
    active: false,
    paused: false,
    remainingSeconds: 90,
    totalSeconds: 90,
    exerciseName: null,
    justFinished: false,
  });

  // Auth state listener
  useEffect(() => {
    const fallbackTimer = window.setTimeout(() => {
      setAuthLoading(false);
    }, 5000);

    const unsub = onAuthStateChanged(
      auth,
      (user) => {
        window.clearTimeout(fallbackTimer);
        setAuthUser(user);
        setAuthLoading(false);
        if (!user) {
          setProfile(createDefaultProfile('guest'));
          setDays(DEFAULT_WEEKLY_DAYS);
          setSessions([]);
          setSelectedDayIndexState(0);
          setLastReplanSummary(null);
          setStreakInfo({
            currentStreak: 0,
            longestStreak: 0,
            lastCompletedDate: null,
          });
          setLastCompletedSession(null);
        }
      },
      () => {
        window.clearTimeout(fallbackTimer);
        setAuthUser(null);
        setAuthLoading(false);
      }
    );
    return () => {
      window.clearTimeout(fallbackTimer);
      unsub();
    };
  }, []);

  // Load user bootstrap state from PostgreSQL API
  const refreshFromServer = useCallback(async (user: User) => {
    setDataLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/user/bootstrap', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const parsed = await parseApiResponse<BootstrapResponse & { error?: string }>(res);
      if (!parsed.ok || !parsed.data) {
        setAiError(parsed.fallbackError || 'Não foi possível carregar seus dados salvos.');
        return;
      }
      const data = parsed.data;
      if (data.profile) setProfile(data.profile);
      if (Array.isArray(data.days) && data.days.length > 0) {
        setDays(data.days);
      }
      if (typeof data.selectedDayIndex === 'number') {
        setSelectedDayIndexState(data.selectedDayIndex);
      }
      setLastReplanSummary(data.lastReplanSummary ?? null);
      if (data.streak) {
        setStreakInfo(data.streak);
      }
      if (Array.isArray(data.sessions)) {
        setSessions(data.sessions);
      }
    } catch {
      setAiError('Erro de conexão ao carregar seus treinos.');
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authUser) return;
    void refreshFromServer(authUser);
  }, [authUser, refreshFromServer]);

  // Countdown interval
  useEffect(() => {
    if (!timer.active || timer.paused) return;

    const interval = window.setInterval(() => {
      setTimer((prev) => {
        if (!prev.active || prev.paused) return prev;
        if (prev.remainingSeconds <= 1) {
          if (profile.soundEnabled) {
            playCompletionChime();
          }
          return {
            ...prev,
            active: false,
            paused: false,
            remainingSeconds: 0,
            justFinished: true,
          };
        }
        return {
          ...prev,
          remainingSeconds: prev.remainingSeconds - 1,
        };
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [timer.active, timer.paused, profile.soundEnabled]);

  const persistDailyUpdate = useCallback(
    async (payload: {
      dayIndex?: number;
      selectedDayIndex?: number;
      day?: WorkoutDayPlan;
      feedbackDiario?: string;
      status?: DailyWorkoutStatus;
    }) => {
      if (!authUser) return;
      try {
        const token = await authUser.getIdToken();
        await fetch('/api/workouts/daily', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
      } catch {
        // Silent retry on next action; state remains responsive
      }
    },
    [authUser]
  );

  const scheduleDailySync = useCallback(
    (payload: {
      dayIndex?: number;
      selectedDayIndex?: number;
      day?: WorkoutDayPlan;
      feedbackDiario?: string;
      status?: DailyWorkoutStatus;
    }) => {
      if (dailySyncTimerRef.current) {
        window.clearTimeout(dailySyncTimerRef.current);
      }
      dailySyncTimerRef.current = window.setTimeout(() => {
        void persistDailyUpdate(payload);
      }, 350);
    },
    [persistDailyUpdate]
  );

  // Auth Actions
  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name.trim()) {
        await firebaseUpdateAuthProfile(cred.user, { displayName: name.trim() });
      }
      const token = await cred.user.getIdToken();
      await fetch('/api/user/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: name.trim() || 'Atleta Vigor' }),
      });
      await refreshFromServer(cred.user);
    },
    [refreshFromServer]
  );

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleAuthProvider);
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  // Timer Controls
  const startRestTimer = useCallback((seconds: number, exerciseName?: string | null) => {
    const safeSec = Math.max(10, Math.min(600, Math.round(seconds)));
    setTimer({
      active: true,
      paused: false,
      remainingSeconds: safeSec,
      totalSeconds: safeSec,
      exerciseName: exerciseName ?? null,
      justFinished: false,
    });
  }, []);

  const pauseResumeTimer = useCallback(() => {
    setTimer((prev) => {
      if (!prev.active) {
        return {
          ...prev,
          active: true,
          paused: false,
          remainingSeconds: prev.remainingSeconds > 0 ? prev.remainingSeconds : prev.totalSeconds,
          justFinished: false,
        };
      }
      return { ...prev, paused: !prev.paused };
    });
  }, []);

  const adjustTimer = useCallback((deltaSeconds: number) => {
    setTimer((prev) => {
      const nextRemaining = Math.max(5, Math.min(600, prev.remainingSeconds + deltaSeconds));
      const nextTotal = Math.max(prev.totalSeconds, nextRemaining);
      return {
        ...prev,
        active: true,
        paused: false,
        remainingSeconds: nextRemaining,
        totalSeconds: nextTotal,
        justFinished: false,
      };
    });
  }, []);

  const skipTimer = useCallback(() => {
    setTimer({
      active: false,
      paused: false,
      remainingSeconds: profile.defaultRestSeconds,
      totalSeconds: profile.defaultRestSeconds,
      exerciseName: null,
      justFinished: false,
    });
  }, [profile.defaultRestSeconds]);

  // Routine Mutators
  const setSelectedDayIndex = useCallback(
    (dayIndex: number) => {
      setLastCompletedSession(null);
      sessionStartRef.current = Date.now();
      setSelectedDayIndexState(dayIndex);
      void persistDailyUpdate({ selectedDayIndex: dayIndex });
    },
    [persistDailyUpdate]
  );

  const setExerciseStatus = useCallback(
    (dayIndex: number, exerciseId: string, status: ExerciseStatus) => {
      let updatedDay: WorkoutDayPlan | undefined;
      const nextDays = days.map((day) => {
        if (day.dayIndex !== dayIndex) return day;
        updatedDay = {
          ...day,
          exercises: day.exercises.map((ex) => {
            if (ex.id !== exerciseId) return ex;
            const nextSets =
              status === 'concluido'
                ? ex.sets.map((s) => ({
                    ...s,
                    completed: true,
                    completedAt: s.completedAt ?? new Date().toISOString(),
                  }))
                : status === 'pulado' || status === 'pendente'
                ? ex.sets.map((s) => ({ ...s, completed: false, completedAt: undefined }))
                : ex.sets;
            return { ...ex, status, sets: nextSets };
          }),
        };
        return updatedDay;
      });
      setDays(nextDays);
      if (updatedDay) {
        void persistDailyUpdate({ day: updatedDay, selectedDayIndex });
      }
    },
    [days, persistDailyUpdate, selectedDayIndex]
  );

  const updateDayFeedback = useCallback(
    (dayIndex: number, feedback: string) => {
      const trimmed = feedback.slice(0, 600);
      const nextDays = days.map((day) =>
        day.dayIndex === dayIndex ? { ...day, feedbackDiario: trimmed } : day
      );
      setDays(nextDays);
      scheduleDailySync({ dayIndex, feedbackDiario: trimmed });
    },
    [days, scheduleDailySync]
  );

  const updateSetWeight = useCallback(
    (dayIndex: number, exerciseId: string, setId: string, displayValue: number) => {
      const weightKg = displayToKg(displayValue, profile.unit);
      let updatedDay: WorkoutDayPlan | undefined;
      const nextDays = days.map((day) => {
        if (day.dayIndex !== dayIndex) return day;
        updatedDay = {
          ...day,
          exercises: day.exercises.map((ex) => {
            if (ex.id !== exerciseId) return ex;
            return {
              ...ex,
              sets: ex.sets.map((s) => (s.id === setId ? { ...s, weightKg } : s)),
            };
          }),
        };
        return updatedDay;
      });
      setDays(nextDays);
      if (updatedDay) {
        scheduleDailySync({ day: updatedDay });
      }
    },
    [days, profile.unit, scheduleDailySync]
  );

  const updateSetReps = useCallback(
    (dayIndex: number, exerciseId: string, setId: string, reps: number) => {
      const safeReps = Number.isNaN(reps) ? 0 : Math.max(0, Math.min(999, Math.round(reps)));
      let updatedDay: WorkoutDayPlan | undefined;
      const nextDays = days.map((day) => {
        if (day.dayIndex !== dayIndex) return day;
        updatedDay = {
          ...day,
          exercises: day.exercises.map((ex) => {
            if (ex.id !== exerciseId) return ex;
            return {
              ...ex,
              sets: ex.sets.map((s) => (s.id === setId ? { ...s, reps: safeReps } : s)),
            };
          }),
        };
        return updatedDay;
      });
      setDays(nextDays);
      if (updatedDay) {
        scheduleDailySync({ day: updatedDay });
      }
    },
    [days, scheduleDailySync]
  );

  const toggleSetComplete = useCallback(
    (dayIndex: number, exerciseId: string, setId: string) => {
      let triggeredRest: { seconds: number; exerciseName: string } | null = null;
      let updatedDay: WorkoutDayPlan | undefined;

      const nextDays = days.map((day) => {
        if (day.dayIndex !== dayIndex) return day;
        updatedDay = {
          ...day,
          exercises: day.exercises.map((ex) => {
            if (ex.id !== exerciseId) return ex;
            const nextSets = ex.sets.map((s) => {
              if (s.id !== setId) return s;
              const nextDone = !s.completed;
              if (nextDone) {
                triggeredRest = {
                  seconds: ex.restSeconds || profile.defaultRestSeconds,
                  exerciseName: ex.name,
                };
              }
              return {
                ...s,
                completed: nextDone,
                completedAt: nextDone ? new Date().toISOString() : undefined,
              };
            });

            const doneCount = nextSets.filter((s) => s.completed).length;
            const derivedStatus: ExerciseStatus =
              doneCount === 0
                ? ex.status === 'pulado'
                  ? 'pulado'
                  : 'pendente'
                : doneCount === nextSets.length
                ? 'concluido'
                : 'parcial';

            return { ...ex, status: derivedStatus, sets: nextSets };
          }),
        };
        return updatedDay;
      });

      setDays(nextDays);
      if (updatedDay) {
        void persistDailyUpdate({ day: updatedDay });
      }

      if (triggeredRest) {
        const { seconds, exerciseName } = triggeredRest;
        startRestTimer(seconds, exerciseName);
      }
    },
    [days, persistDailyUpdate, profile.defaultRestSeconds, startRestTimer]
  );

  const addSet = useCallback(
    (dayIndex: number, exerciseId: string) => {
      let updatedDay: WorkoutDayPlan | undefined;
      const nextDays = days.map((day) => {
        if (day.dayIndex !== dayIndex) return day;
        updatedDay = {
          ...day,
          exercises: day.exercises.map((ex) => {
            if (ex.id !== exerciseId) return ex;
            const lastSet = ex.sets[ex.sets.length - 1];
            const newSet = {
              id: `set-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              weightKg: lastSet ? lastSet.weightKg : 0,
              reps: lastSet ? lastSet.reps : 10,
              completed: false,
            };
            const nextSets = [...ex.sets, newSet];
            return {
              ...ex,
              status: ex.status === 'concluido' ? 'parcial' : ex.status,
              sets: nextSets,
            };
          }),
        };
        return updatedDay;
      });
      setDays(nextDays);
      if (updatedDay) {
        void persistDailyUpdate({ day: updatedDay });
      }
    },
    [days, persistDailyUpdate]
  );

  const removeSet = useCallback(
    (dayIndex: number, exerciseId: string, setId: string) => {
      let updatedDay: WorkoutDayPlan | undefined;
      const nextDays = days.map((day) => {
        if (day.dayIndex !== dayIndex) return day;
        updatedDay = {
          ...day,
          exercises: day.exercises.map((ex) => {
            if (ex.id !== exerciseId || ex.sets.length <= 1) return ex;
            return { ...ex, sets: ex.sets.filter((s) => s.id !== setId) };
          }),
        };
        return updatedDay;
      });
      setDays(nextDays);
      if (updatedDay) {
        void persistDailyUpdate({ day: updatedDay });
      }
    },
    [days, persistDailyUpdate]
  );

  const addExercise = useCallback(
    (dayIndex: number, mode: WorkoutMode, input: NewExerciseInput) => {
      const weightKg = displayToKg(input.weightDisplay, profile.unit);
      const count = Math.max(1, Math.min(8, input.setsCount));
      const newEx: ExerciseItem = {
        id: `ex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: input.name.trim(),
        mode,
        muscleGroup: input.muscleGroup,
        repsOrDuration: `${Math.max(1, input.reps)} reps`,
        restSeconds: input.restSeconds,
        note: input.note.trim() || 'Execução controlada mantendo boa postura.',
        status: 'pendente',
        sets: Array.from({ length: count }, (_, idx) => ({
          id: `set-${Date.now()}-${idx}`,
          weightKg,
          reps: Math.max(1, input.reps),
          completed: false,
        })),
      };

      let updatedDay: WorkoutDayPlan | undefined;
      const nextDays = days.map((day) => {
        if (day.dayIndex !== dayIndex) return day;
        updatedDay = { ...day, exercises: [...day.exercises, newEx] };
        return updatedDay;
      });
      setDays(nextDays);
      if (updatedDay) {
        void persistDailyUpdate({ day: updatedDay });
      }
    },
    [days, persistDailyUpdate, profile.unit]
  );

  const removeExercise = useCallback(
    (dayIndex: number, exerciseId: string) => {
      let updatedDay: WorkoutDayPlan | undefined;
      const nextDays = days.map((day) => {
        if (day.dayIndex !== dayIndex) return day;
        updatedDay = {
          ...day,
          exercises: day.exercises.filter((ex) => ex.id !== exerciseId),
        };
        return updatedDay;
      });
      setDays(nextDays);
      if (updatedDay) {
        void persistDailyUpdate({ day: updatedDay });
      }
    },
    [days, persistDailyUpdate]
  );

  const finishWorkoutDay = useCallback(
    async (
      dayIndex: number,
      feedbackOverride?: string
    ): Promise<WorkoutSessionLog | null> => {
      if (!authUser) return null;
      const day = days.find((d) => d.dayIndex === dayIndex);
      if (!day) return null;

      const elapsedSeconds = Math.max(
        600,
        Math.round((Date.now() - sessionStartRef.current) / 1000)
      );

      try {
        const token = await authUser.getIdToken();
        const res = await fetch('/api/workouts/complete', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            day,
            durationSeconds: Math.min(5400, elapsedSeconds),
            feedbackDiario: feedbackOverride ?? day.feedbackDiario ?? '',
          }),
        });

        const parsed = await parseApiResponse<{
          session?: WorkoutSessionLog;
          streak?: UserStreakInfo;
          status?: DailyWorkoutStatus;
          error?: string;
        }>(res);

        if (!parsed.ok || !parsed.data?.session || !parsed.data?.streak || !parsed.data?.status) {
          setAiError(parsed.fallbackError || 'Erro ao registrar conclusão do treino.');
          return null;
        }

        const data = {
          session: parsed.data.session,
          streak: parsed.data.streak,
          status: parsed.data.status,
        };

        setSessions((prev) => [data.session, ...prev]);
        setStreakInfo(data.streak);
        setDays((prev) =>
          prev.map((d) =>
            d.dayIndex === dayIndex
              ? {
                  ...d,
                  status: data.status,
                  feedbackDiario: feedbackOverride ?? d.feedbackDiario ?? '',
                }
              : d
          )
        );
        setLastCompletedSession(data.session);
        return data.session;
      } catch {
        setAiError('Erro de conexão ao registrar treino do dia.');
        return null;
      }
    },
    [authUser, days]
  );

  const resetDayProgress = useCallback(
    (dayIndex: number) => {
      setLastCompletedSession(null);
      sessionStartRef.current = Date.now();
      let updatedDay: WorkoutDayPlan | undefined;
      const nextDays = days.map((day) => {
        if (day.dayIndex !== dayIndex) return day;
        updatedDay = {
          ...day,
          status: 'pendente',
          feedbackDiario: '',
          exercises: day.exercises.map((ex) => ({
            ...ex,
            status: 'pendente' as const,
            sets: ex.sets.map((s) => ({ ...s, completed: false, completedAt: undefined })),
          })),
        };
        return updatedDay;
      });
      setDays(nextDays);
      if (updatedDay) {
        void persistDailyUpdate({ day: updatedDay, status: 'pendente', feedbackDiario: '' });
      }
    },
    [days, persistDailyUpdate]
  );

  // Profile CRUD: Update / Create
  const updateUserProfile = useCallback(
    async (partial: Partial<UserProfile>) => {
      if (!authUser) return;
      const token = await authUser.getIdToken();
      const res = await fetch('/api/user/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(partial),
      });

      const parsed = await parseApiResponse<{
        profile?: UserProfile;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.profile) {
        throw new Error(parsed.fallbackError || 'Erro ao atualizar perfil.');
      }
      setProfile(parsed.data.profile);
    },
    [authUser]
  );

  // Profile CRUD: Delete
  const deleteProfileAndData = useCallback(async () => {
    if (!authUser) return;
    const token = await authUser.getIdToken();
    const res = await fetch('/api/user/profile', {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const parsed = await parseApiResponse<{ deleted?: boolean; error?: string }>(res);
    if (!parsed.ok) {
      setAiError(parsed.fallbackError || 'Não foi possível excluir os dados do usuário.');
      return;
    }
    await signOut(auth);
  }, [authUser]);

  // Gemini Route: Generate Weekly Workout (also persists in PostgreSQL on server)
  const generateAiRoutine = useCallback(
    async (overrideProfile?: UserProfile): Promise<boolean> => {
      if (!authUser) return false;
      const targetProfile = overrideProfile ?? profile;
      setAiBusy(true);
      setAiError(null);

      try {
        const token = await authUser.getIdToken();
        const res = await fetch('/api/generate-workout', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            goal: targetProfile.goal,
            level: targetProfile.level,
            primaryMode: targetProfile.primaryMode,
            homeEquipment: targetProfile.homeEquipment,
            maxSessionMinutes: targetProfile.maxSessionMinutes,
            trainingDays: targetProfile.trainingDays,
            unit: targetProfile.unit,
          }),
        });

        const parsed = await parseApiResponse<{
          days?: WorkoutDayPlan[];
          summary?: string;
          selectedDayIndex?: number;
          error?: string;
        }>(res);
        const generatedDays = parsed.data?.days;
        if (!parsed.ok || !parsed.data || !generatedDays) {
          setAiError(parsed.fallbackError || 'Não foi possível gerar a rotina agora.');
          return false;
        }
        const data = parsed.data;

        const firstActiveDay =
          typeof data.selectedDayIndex === 'number'
            ? data.selectedDayIndex
            : targetProfile.trainingDays[0] ?? 0;
        const summary =
          data.summary ||
          'Rotina semanal personalizada gerada pela IA com base no seu perfil.';

        setDays(generatedDays);
        setSelectedDayIndexState(firstActiveDay);
        setLastReplanSummary(summary);
        return true;
      } catch (error) {
        setAiError(
          error instanceof Error ? error.message : 'Erro de conexão ao gerar rotina.'
        );
        return false;
      } finally {
        setAiBusy(false);
      }
    },
    [authUser, profile]
  );

  // Gemini Route: Replan Workout (also persists in PostgreSQL on server)
  const replanWorkout = useCallback(
    async (dayContext: DayReplanContext): Promise<boolean> => {
      if (!authUser) return false;
      setAiBusy(true);
      setAiError(null);

      try {
        const token = await authUser.getIdToken();
        const res = await fetch('/api/replan-workout', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            profile,
            currentDayIndex: selectedDayIndex,
            days,
            dayContext,
          }),
        });

        const parsed = await parseApiResponse<{
          replanSummary?: string;
          updatedDays?: WorkoutDayPlan[];
          error?: string;
        }>(res);
        const updatedDays = parsed.data?.updatedDays;
        if (!parsed.ok || !parsed.data || !updatedDays) {
          setAiError(parsed.fallbackError || 'Não foi possível replanejar o treino agora.');
          return false;
        }
        const data = parsed.data;

        const summary =
          data.replanSummary ||
          'Treino adaptado para manter sua consistência sem sobrecarga.';
        setDays(updatedDays);
        setLastReplanSummary(summary);
        return true;
      } catch (error) {
        setAiError(
          error instanceof Error ? error.message : 'Erro de conexão ao replanejar treino.'
        );
        return false;
      } finally {
        setAiBusy(false);
      }
    },
    [authUser, days, profile, selectedDayIndex]
  );

  const dismissCompletionBanner = useCallback(() => {
    setLastCompletedSession(null);
  }, []);

  const clearAiError = useCallback(() => {
    setAiError(null);
  }, []);

  const personalRecords = useMemo(() => computePersonalRecords(days), [days]);
  const weeklyCompletedDays = useMemo(() => computeWeeklyCompletedDays(sessions), [sessions]);

  const value: VigorContextValue = {
    authUser,
    authLoading,
    dataLoading,
    aiBusy,
    aiError,
    clearAiError,
    profile,
    days,
    sessions,
    selectedDayIndex,
    lastReplanSummary,
    timer,
    personalRecords,
    weeklyCompletedDays,
    streakCount: streakInfo.currentStreak,
    longestStreak: streakInfo.longestStreak,
    lastCompletedDate: streakInfo.lastCompletedDate,
    lastCompletedSession,
    dismissCompletionBanner,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    signOutUser,
    setSelectedDayIndex,
    setExerciseStatus,
    updateDayFeedback,
    updateSetWeight,
    updateSetReps,
    toggleSetComplete,
    addSet,
    removeSet,
    addExercise,
    removeExercise,
    finishWorkoutDay,
    resetDayProgress,
    startRestTimer,
    pauseResumeTimer,
    adjustTimer,
    skipTimer,
    updateUserProfile,
    deleteProfileAndData,
    generateAiRoutine,
    replanWorkout,
  };

  return <VigorContext.Provider value={value}>{children}</VigorContext.Provider>;
}

export function useVigor() {
  const ctx = useContext(VigorContext);
  if (!ctx) {
    throw new Error('useVigor deve ser utilizado dentro de VigorProvider');
  }
  return ctx;
}
