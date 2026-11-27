import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  dailyWorkouts,
  userProfiles,
  userStreaks,
  workoutPlans,
  workoutSessions,
} from './schema.ts';
import { DEFAULT_WEEKLY_DAYS, createDefaultProfile } from '../../lib/seed-data.ts';
import type {
  DailyWorkoutStatus,
  ExerciseItem,
  ExperienceLevel,
  HomeEquipment,
  PrimaryTrainingMode,
  TrainingGoal,
  UserProfile,
  UserStreakInfo,
  WeightUnit,
  WorkoutDayPlan,
  WorkoutMode,
  WorkoutSessionLog,
} from '../../lib/types.ts';

export interface BootstrapPayload {
  profile: UserProfile;
  planId: number;
  selectedDayIndex: number;
  lastReplanSummary: string | null;
  days: WorkoutDayPlan[];
  streak: UserStreakInfo;
  sessions: WorkoutSessionLog[];
}

function summarizeDayExercises(exercises: ExerciseItem[]) {
  let completedSets = 0;
  let totalSets = 0;
  let totalVolumeKg = 0;
  let completedExercises = 0;
  let partialExercises = 0;
  let skippedExercises = 0;

  for (const ex of exercises) {
    for (const s of ex.sets) {
      totalSets += 1;
      if (s.completed || ex.status === 'concluido') {
        completedSets += 1;
        totalVolumeKg += s.weightKg * s.reps;
      }
    }
    if (ex.status === 'concluido') completedExercises += 1;
    else if (ex.status === 'parcial') partialExercises += 1;
    else if (ex.status === 'pulado') skippedExercises += 1;
  }

  let derivedStatus: DailyWorkoutStatus = 'pendente';
  if (exercises.length > 0) {
    if (completedExercises === exercises.length) {
      derivedStatus = 'concluido';
    } else if (skippedExercises === exercises.length) {
      derivedStatus = 'pulado';
    } else if (completedSets > 0 || partialExercises > 0 || completedExercises > 0) {
      derivedStatus = 'em_andamento';
    }
  }

  return {
    completedSets,
    totalSets,
    totalVolumeKg: Math.round(totalVolumeKg),
    derivedStatus,
  };
}

function mapProfileRow(row: typeof userProfiles.$inferSelect): UserProfile {
  return {
    uid: row.uid,
    name: row.name,
    goal: row.goal as TrainingGoal,
    level: row.level as ExperienceLevel,
    primaryMode: row.preferredMode as PrimaryTrainingMode,
    homeEquipment: (Array.isArray(row.homeEquipment)
      ? row.homeEquipment
      : ['peso_corporal']) as HomeEquipment[],
    maxSessionMinutes: row.maxSessionMinutes,
    trainingDays: Array.isArray(row.trainingDays) ? row.trainingDays : [0, 1, 2, 3, 4],
    unit: row.unit as WeightUnit,
    defaultRestSeconds: ([45, 60, 90, 120].includes(row.defaultRestSeconds)
      ? row.defaultRestSeconds
      : 90) as 45 | 60 | 90 | 120,
    soundEnabled: row.soundEnabled,
    avatarUrl: row.avatarUrl,
  };
}

function mapDailyWorkoutRow(row: typeof dailyWorkouts.$inferSelect): WorkoutDayPlan {
  return {
    dayIndex: row.dayIndex,
    shortDay: row.shortDay,
    dayName: row.dayName,
    focusTitle: row.focusTitle,
    mode: (row.ambiente === 'casa' ? 'casa' : 'academia') as WorkoutMode,
    status: row.status as DailyWorkoutStatus,
    feedbackDiario: row.feedbackDiario || '',
    estimatedMinutes: row.estimatedMinutes,
    isRestDay: row.isRestDay,
    isMinimumViable: row.isMinimumViable,
    exercises: Array.isArray(row.exercises) ? row.exercises : [],
  };
}

function mapSessionRow(row: typeof workoutSessions.$inferSelect): WorkoutSessionLog {
  return {
    id: String(row.id),
    dateIso: row.dateIso,
    dayIndex: row.dayIndex,
    dayName: row.dayName,
    focusTitle: row.focusTitle,
    mode: (row.ambiente === 'casa' ? 'casa' : 'academia') as WorkoutMode,
    durationSeconds: row.durationSeconds,
    totalVolumeKg: row.totalVolumeKg,
    completedSets: row.completedSets,
    totalSets: row.totalSets,
    feedbackDiario: row.feedbackDiario || '',
    minimumViableCompleted: row.minimumViableCompleted,
  };
}

async function ensureActivePlanForUser(uid: string, goalSnapshot: string) {
  const existingPlans = await db
    .select()
    .from(workoutPlans)
    .where(and(eq(workoutPlans.userUid, uid), eq(workoutPlans.isActive, true)))
    .orderBy(desc(workoutPlans.id))
    .limit(1);

  if (existingPlans.length > 0) {
    return existingPlans[0];
  }

  const inserted = await db
    .insert(workoutPlans)
    .values({
      userUid: uid,
      title: 'Rotina Semanal Híbrida',
      goalSnapshot,
      selectedDayIndex: 0,
      lastReplanSummary: '',
      isActive: true,
    })
    .returning();

  const plan = inserted[0];

  const seedRows = DEFAULT_WEEKLY_DAYS.map((day) => {
    const summary = summarizeDayExercises(day.exercises);
    return {
      planId: plan.id,
      userUid: uid,
      dayIndex: day.dayIndex,
      shortDay: day.shortDay,
      dayName: day.dayName,
      focusTitle: day.focusTitle,
      ambiente: day.mode,
      status: 'pendente' as DailyWorkoutStatus,
      estimatedMinutes: day.estimatedMinutes,
      isRestDay: Boolean(day.isRestDay),
      isMinimumViable: Boolean(day.isMinimumViable),
      exercises: day.exercises,
      feedbackDiario: '',
      completedSets: summary.completedSets,
      totalSets: summary.totalSets,
      totalVolumeKg: summary.totalVolumeKg,
    };
  });

  await db.insert(dailyWorkouts).values(seedRows).onConflictDoNothing();
  return plan;
}

export async function getOrCreateUserBootstrap(
  uid: string,
  displayName?: string | null
): Promise<BootstrapPayload> {
  try {
    const def = createDefaultProfile(uid, displayName);

    await db
      .insert(userProfiles)
      .values({
        uid,
        name: def.name,
        goal: def.goal,
        level: def.level,
        preferredMode: def.primaryMode,
        homeEquipment: def.homeEquipment,
        maxSessionMinutes: def.maxSessionMinutes,
        trainingDays: def.trainingDays,
        unit: def.unit,
        defaultRestSeconds: def.defaultRestSeconds,
        soundEnabled: def.soundEnabled,
        avatarUrl: def.avatarUrl,
      })
      .onConflictDoNothing({ target: userProfiles.uid });

    const profileRows = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.uid, uid))
      .limit(1);

    const profileRow = profileRows[0];
    if (!profileRow) {
      throw new Error('Perfil de usuário não encontrado.');
    }

    await db
      .insert(userStreaks)
      .values({
        userUid: uid,
        currentStreak: 0,
        longestStreak: 0,
        lastCompletedDate: null,
      })
      .onConflictDoNothing({ target: userStreaks.userUid });

    const streakRows = await db
      .select()
      .from(userStreaks)
      .where(eq(userStreaks.userUid, uid))
      .limit(1);

    const plan = await ensureActivePlanForUser(uid, profileRow.goal);

    const dayRows = await db
      .select()
      .from(dailyWorkouts)
      .where(and(eq(dailyWorkouts.planId, plan.id), eq(dailyWorkouts.userUid, uid)))
      .orderBy(asc(dailyWorkouts.dayIndex));

    const sessionRows = await db
      .select()
      .from(workoutSessions)
      .where(eq(workoutSessions.userUid, uid))
      .orderBy(desc(workoutSessions.createdAt))
      .limit(50);

    const streakRow = streakRows[0];

    return {
      profile: mapProfileRow(profileRow),
      planId: plan.id,
      selectedDayIndex: plan.selectedDayIndex,
      lastReplanSummary: plan.lastReplanSummary ? plan.lastReplanSummary : null,
      days:
        dayRows.length > 0
          ? dayRows.map(mapDailyWorkoutRow)
          : DEFAULT_WEEKLY_DAYS.map((d) => ({ ...d, status: 'pendente', feedbackDiario: '' })),
      streak: {
        currentStreak: streakRow?.currentStreak ?? 0,
        longestStreak: streakRow?.longestStreak ?? 0,
        lastCompletedDate: streakRow?.lastCompletedDate ?? null,
      },
      sessions: sessionRows.map(mapSessionRow),
    };
  } catch (error) {
    console.error('Database bootstrap failed:', error);
    throw new Error('Não foi possível carregar os dados da conta no banco.', {
      cause: error,
    });
  }
}

export async function updateUserProfileDb(
  uid: string,
  partial: Partial<UserProfile>
): Promise<UserProfile> {
  try {
    const def = createDefaultProfile(uid, partial.name);
    const nextName = (partial.name ?? def.name).trim() || 'Atleta Vigor';
    const nextGoal = partial.goal ?? def.goal;
    const nextLevel = partial.level ?? def.level;
    const nextPreferredMode = partial.primaryMode ?? def.primaryMode;
    const nextHomeEquipment =
      partial.homeEquipment && partial.homeEquipment.length > 0
        ? partial.homeEquipment
        : def.homeEquipment;
    const nextMaxMinutes = Math.max(
      15,
      Math.min(180, Math.round(partial.maxSessionMinutes ?? def.maxSessionMinutes))
    );
    const nextTrainingDays =
      partial.trainingDays && partial.trainingDays.length > 0
        ? Array.from(new Set(partial.trainingDays)).sort((a, b) => a - b)
        : def.trainingDays;
    const nextUnit = partial.unit ?? def.unit;
    const nextRest = partial.defaultRestSeconds ?? def.defaultRestSeconds;
    const nextSound = partial.soundEnabled ?? def.soundEnabled;
    const nextAvatar = partial.avatarUrl ?? def.avatarUrl;

    const existing = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.uid, uid))
      .limit(1);

    if (existing.length === 0) {
      const inserted = await db
        .insert(userProfiles)
        .values({
          uid,
          name: nextName,
          goal: nextGoal,
          level: nextLevel,
          preferredMode: nextPreferredMode,
          homeEquipment: nextHomeEquipment,
          maxSessionMinutes: nextMaxMinutes,
          trainingDays: nextTrainingDays,
          unit: nextUnit,
          defaultRestSeconds: nextRest,
          soundEnabled: nextSound,
          avatarUrl: nextAvatar,
        })
        .returning();
      return mapProfileRow(inserted[0]);
    }

    const curr = existing[0];
    const updated = await db
      .update(userProfiles)
      .set({
        name: partial.name !== undefined ? nextName : curr.name,
        goal: partial.goal ?? curr.goal,
        level: partial.level ?? curr.level,
        preferredMode: partial.primaryMode ?? curr.preferredMode,
        homeEquipment:
          partial.homeEquipment !== undefined
            ? nextHomeEquipment
            : curr.homeEquipment,
        maxSessionMinutes:
          partial.maxSessionMinutes !== undefined
            ? nextMaxMinutes
            : curr.maxSessionMinutes,
        trainingDays:
          partial.trainingDays !== undefined ? nextTrainingDays : curr.trainingDays,
        unit: partial.unit ?? curr.unit,
        defaultRestSeconds: partial.defaultRestSeconds ?? curr.defaultRestSeconds,
        soundEnabled:
          partial.soundEnabled !== undefined ? partial.soundEnabled : curr.soundEnabled,
        avatarUrl: partial.avatarUrl ?? curr.avatarUrl,
        updatedAt: new Date(),
      })
      .where(eq(userProfiles.uid, uid))
      .returning();

    return mapProfileRow(updated[0]);
  } catch (error) {
    console.error('Database profile update failed:', error);
    throw new Error('Não foi possível atualizar o perfil no banco de dados.', {
      cause: error,
    });
  }
}

export async function deleteUserProfileDb(uid: string): Promise<void> {
  try {
    await db.delete(userProfiles).where(eq(userProfiles.uid, uid));
  } catch (error) {
    console.error('Database profile delete failed:', error);
    throw new Error('Não foi possível excluir os dados do usuário no banco.', {
      cause: error,
    });
  }
}

export async function updateDailyWorkoutDb(
  uid: string,
  payload: {
    dayIndex?: number;
    selectedDayIndex?: number;
    day?: WorkoutDayPlan;
    feedbackDiario?: string;
    status?: DailyWorkoutStatus;
  }
): Promise<void> {
  try {
    const plan = await ensureActivePlanForUser(uid, 'hipertrofia');

    if (
      typeof payload.selectedDayIndex === 'number' &&
      payload.selectedDayIndex >= 0 &&
      payload.selectedDayIndex <= 6
    ) {
      await db
        .update(workoutPlans)
        .set({
          selectedDayIndex: payload.selectedDayIndex,
          updatedAt: new Date(),
        })
        .where(and(eq(workoutPlans.id, plan.id), eq(workoutPlans.userUid, uid)));
    }

    if (payload.day) {
      const day = payload.day;
      const summary = summarizeDayExercises(day.exercises);
      const nextStatus: DailyWorkoutStatus =
        payload.status ?? day.status ?? summary.derivedStatus;
      const feedback = (payload.feedbackDiario ?? day.feedbackDiario ?? '').slice(0, 600);

      await db
        .insert(dailyWorkouts)
        .values({
          planId: plan.id,
          userUid: uid,
          dayIndex: day.dayIndex,
          shortDay: day.shortDay,
          dayName: day.dayName,
          focusTitle: day.focusTitle,
          ambiente: day.mode,
          status: nextStatus,
          estimatedMinutes: day.estimatedMinutes,
          isRestDay: Boolean(day.isRestDay),
          isMinimumViable: Boolean(day.isMinimumViable),
          exercises: day.exercises,
          feedbackDiario: feedback,
          completedSets: summary.completedSets,
          totalSets: summary.totalSets,
          totalVolumeKg: summary.totalVolumeKg,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [dailyWorkouts.planId, dailyWorkouts.dayIndex],
          set: {
            focusTitle: day.focusTitle,
            ambiente: day.mode,
            status: nextStatus,
            estimatedMinutes: day.estimatedMinutes,
            isRestDay: Boolean(day.isRestDay),
            isMinimumViable: Boolean(day.isMinimumViable),
            exercises: day.exercises,
            feedbackDiario: feedback,
            completedSets: summary.completedSets,
            totalSets: summary.totalSets,
            totalVolumeKg: summary.totalVolumeKg,
            updatedAt: new Date(),
          },
        });
    } else if (
      typeof payload.dayIndex === 'number' &&
      payload.dayIndex >= 0 &&
      payload.dayIndex <= 6 &&
      (payload.feedbackDiario !== undefined || payload.status !== undefined)
    ) {
      const updateFields: Partial<typeof dailyWorkouts.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (payload.feedbackDiario !== undefined) {
        updateFields.feedbackDiario = payload.feedbackDiario.slice(0, 600);
      }
      if (payload.status !== undefined) {
        updateFields.status = payload.status;
      }

      await db
        .update(dailyWorkouts)
        .set(updateFields)
        .where(
          and(
            eq(dailyWorkouts.planId, plan.id),
            eq(dailyWorkouts.userUid, uid),
            eq(dailyWorkouts.dayIndex, payload.dayIndex)
          )
        );
    }
  } catch (error) {
    console.error('Database daily workout update failed:', error);
    throw new Error('Não foi possível salvar o progresso do treino no banco.', {
      cause: error,
    });
  }
}

export async function completeDailyWorkoutDb(
  uid: string,
  payload: {
    day: WorkoutDayPlan;
    durationSeconds: number;
    feedbackDiario?: string;
  }
): Promise<{
  session: WorkoutSessionLog;
  streak: UserStreakInfo;
  status: DailyWorkoutStatus;
}> {
  try {
    const plan = await ensureActivePlanForUser(uid, 'hipertrofia');
    const summary = summarizeDayExercises(payload.day.exercises);
    const feedback = (payload.feedbackDiario ?? payload.day.feedbackDiario ?? '').slice(0, 600);
    const finalStatus: DailyWorkoutStatus =
      summary.completedSets === summary.totalSets && summary.totalSets > 0
        ? 'concluido'
        : summary.completedSets > 0 || payload.day.isMinimumViable
        ? 'parcial'
        : 'concluido';

    const now = new Date();
    const dateIso = now.toISOString();
    const todayDateStr = dateIso.slice(0, 10);
    const yesterdayDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const yesterdayStr = yesterdayDate.toISOString().slice(0, 10);

    const safeDuration = Math.max(60, Math.min(10800, Math.round(payload.durationSeconds)));

    const insertedSessions = await db
      .insert(workoutSessions)
      .values({
        userUid: uid,
        dateIso,
        dayIndex: payload.day.dayIndex,
        dayName: payload.day.dayName,
        focusTitle: payload.day.focusTitle,
        ambiente: payload.day.mode,
        durationSeconds: safeDuration,
        totalVolumeKg: summary.totalVolumeKg,
        completedSets: summary.completedSets,
        totalSets: summary.totalSets,
        feedbackDiario: feedback,
        minimumViableCompleted: Boolean(payload.day.isMinimumViable),
      })
      .returning();

    await db
      .update(dailyWorkouts)
      .set({
        ambiente: payload.day.mode,
        status: finalStatus,
        exercises: payload.day.exercises,
        feedbackDiario: feedback,
        completedSets: summary.completedSets,
        totalSets: summary.totalSets,
        totalVolumeKg: summary.totalVolumeKg,
        completedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(dailyWorkouts.planId, plan.id),
          eq(dailyWorkouts.userUid, uid),
          eq(dailyWorkouts.dayIndex, payload.day.dayIndex)
        )
      );

    const existingStreaks = await db
      .select()
      .from(userStreaks)
      .where(eq(userStreaks.userUid, uid))
      .limit(1);

    const prevStreak = existingStreaks[0];
    let nextCurrent = 1;
    if (prevStreak) {
      if (prevStreak.lastCompletedDate === todayDateStr) {
        nextCurrent = Math.max(1, prevStreak.currentStreak);
      } else if (prevStreak.lastCompletedDate === yesterdayStr) {
        nextCurrent = prevStreak.currentStreak + 1;
      } else {
        nextCurrent = 1;
      }
    }
    const nextLongest = Math.max(prevStreak?.longestStreak ?? 0, nextCurrent);

    await db
      .insert(userStreaks)
      .values({
        userUid: uid,
        currentStreak: nextCurrent,
        longestStreak: nextLongest,
        lastCompletedDate: todayDateStr,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: userStreaks.userUid,
        set: {
          currentStreak: nextCurrent,
          longestStreak: nextLongest,
          lastCompletedDate: todayDateStr,
          updatedAt: now,
        },
      });

    return {
      session: mapSessionRow(insertedSessions[0]),
      streak: {
        currentStreak: nextCurrent,
        longestStreak: nextLongest,
        lastCompletedDate: todayDateStr,
      },
      status: finalStatus,
    };
  } catch (error) {
    console.error('Database complete workout failed:', error);
    throw new Error('Não foi possível registrar a conclusão do treino no banco.', {
      cause: error,
    });
  }
}

export async function saveGeneratedOrReplannedPlanDb(
  uid: string,
  days: WorkoutDayPlan[],
  summary: string,
  selectedDayIndex?: number,
  goalSnapshot?: string
): Promise<void> {
  try {
    // Ensure user profile & streak exist first
    const profileRows = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.uid, uid))
      .limit(1);

    if (profileRows.length === 0) {
      await getOrCreateUserBootstrap(uid);
    }

    const plan = await ensureActivePlanForUser(uid, goalSnapshot ?? 'hipertrofia');

    const updatePlanFields: Partial<typeof workoutPlans.$inferInsert> = {
      lastReplanSummary: summary.slice(0, 580),
      updatedAt: new Date(),
    };
    if (goalSnapshot) {
      updatePlanFields.goalSnapshot = goalSnapshot;
    }
    if (
      typeof selectedDayIndex === 'number' &&
      selectedDayIndex >= 0 &&
      selectedDayIndex <= 6
    ) {
      updatePlanFields.selectedDayIndex = selectedDayIndex;
    }

    await db
      .update(workoutPlans)
      .set(updatePlanFields)
      .where(and(eq(workoutPlans.id, plan.id), eq(workoutPlans.userUid, uid)));

    for (const day of days) {
      const s = summarizeDayExercises(day.exercises);
      const nextStatus: DailyWorkoutStatus = day.status ?? s.derivedStatus;
      await db
        .insert(dailyWorkouts)
        .values({
          planId: plan.id,
          userUid: uid,
          dayIndex: day.dayIndex,
          shortDay: day.shortDay,
          dayName: day.dayName,
          focusTitle: day.focusTitle,
          ambiente: day.mode,
          status: nextStatus,
          estimatedMinutes: day.estimatedMinutes,
          isRestDay: Boolean(day.isRestDay),
          isMinimumViable: Boolean(day.isMinimumViable),
          exercises: day.exercises,
          feedbackDiario: (day.feedbackDiario ?? '').slice(0, 600),
          completedSets: s.completedSets,
          totalSets: s.totalSets,
          totalVolumeKg: s.totalVolumeKg,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [dailyWorkouts.planId, dailyWorkouts.dayIndex],
          set: {
            shortDay: day.shortDay,
            dayName: day.dayName,
            focusTitle: day.focusTitle,
            ambiente: day.mode,
            status: nextStatus,
            estimatedMinutes: day.estimatedMinutes,
            isRestDay: Boolean(day.isRestDay),
            isMinimumViable: Boolean(day.isMinimumViable),
            exercises: day.exercises,
            feedbackDiario: (day.feedbackDiario ?? '').slice(0, 600),
            completedSets: s.completedSets,
            totalSets: s.totalSets,
            totalVolumeKg: s.totalVolumeKg,
            updatedAt: new Date(),
          },
        });
    }
  } catch (error) {
    console.error('Database save workout plan failed:', error);
    throw new Error('Não foi possível salvar a rotina semanal no banco.', {
      cause: error,
    });
  }
}
