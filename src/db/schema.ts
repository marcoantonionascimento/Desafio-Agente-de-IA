import { relations } from 'drizzle-orm';
import {
  boolean,
  date,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { ExerciseItem } from '../../lib/types.ts';

export const userProfiles = pgTable('user_profiles', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  name: text('name').notNull(),
  goal: text('goal').notNull().default('hipertrofia'),
  level: text('level').notNull().default('intermediario'),
  preferredMode: text('preferred_mode').notNull().default('hibrido'),
  homeEquipment: jsonb('home_equipment')
    .$type<string[]>()
    .notNull()
    .default(['peso_corporal', 'halteres']),
  maxSessionMinutes: integer('max_session_minutes').notNull().default(50),
  trainingDays: jsonb('training_days')
    .$type<number[]>()
    .notNull()
    .default([0, 1, 2, 3, 4]),
  unit: text('unit').notNull().default('kg'),
  defaultRestSeconds: integer('default_rest_seconds').notNull().default(90),
  soundEnabled: boolean('sound_enabled').notNull().default(true),
  avatarUrl: text('avatar_url')
    .notNull()
    .default('/images/vigor_athlete_avatar.jpg'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const workoutPlans = pgTable('workout_plans', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .notNull()
    .references(() => userProfiles.uid, { onDelete: 'cascade' }),
  title: text('title').notNull().default('Rotina Semanal Híbrida'),
  goalSnapshot: text('goal_snapshot').notNull().default('hipertrofia'),
  selectedDayIndex: integer('selected_day_index').notNull().default(0),
  lastReplanSummary: text('last_replan_summary').default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const dailyWorkouts = pgTable(
  'daily_workouts',
  {
    id: serial('id').primaryKey(),
    planId: integer('plan_id')
      .notNull()
      .references(() => workoutPlans.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => userProfiles.uid, { onDelete: 'cascade' }),
    dayIndex: integer('day_index').notNull(),
    shortDay: text('short_day').notNull(),
    dayName: text('day_name').notNull(),
    focusTitle: text('focus_title').notNull(),
    ambiente: text('ambiente').notNull().default('academia'),
    status: text('status').notNull().default('pendente'),
    estimatedMinutes: integer('estimated_minutes').notNull().default(45),
    isRestDay: boolean('is_rest_day').notNull().default(false),
    isMinimumViable: boolean('is_minimum_viable').notNull().default(false),
    exercises: jsonb('exercises').$type<ExerciseItem[]>().notNull().default([]),
    feedbackDiario: text('feedback_diario').notNull().default(''),
    completedSets: integer('completed_sets').notNull().default(0),
    totalSets: integer('total_sets').notNull().default(0),
    totalVolumeKg: integer('total_volume_kg').notNull().default(0),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('daily_workouts_plan_day_idx').on(table.planId, table.dayIndex),
  ]
);

export const userStreaks = pgTable('user_streaks', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .notNull()
    .unique()
    .references(() => userProfiles.uid, { onDelete: 'cascade' }),
  currentStreak: integer('current_streak').notNull().default(0),
  longestStreak: integer('longest_streak').notNull().default(0),
  lastCompletedDate: date('last_completed_date'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const workoutSessions = pgTable('workout_sessions', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .notNull()
    .references(() => userProfiles.uid, { onDelete: 'cascade' }),
  dateIso: text('date_iso').notNull(),
  dayIndex: integer('day_index').notNull(),
  dayName: text('day_name').notNull(),
  focusTitle: text('focus_title').notNull(),
  ambiente: text('ambiente').notNull(),
  durationSeconds: integer('duration_seconds').notNull(),
  totalVolumeKg: integer('total_volume_kg').notNull(),
  completedSets: integer('completed_sets').notNull(),
  totalSets: integer('total_sets').notNull(),
  feedbackDiario: text('feedback_diario').notNull().default(''),
  minimumViableCompleted: boolean('minimum_viable_completed').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const userProfilesRelations = relations(userProfiles, ({ many, one }) => ({
  workoutPlans: many(workoutPlans),
  dailyWorkouts: many(dailyWorkouts),
  workoutSessions: many(workoutSessions),
  streak: one(userStreaks, {
    fields: [userProfiles.uid],
    references: [userStreaks.userUid],
  }),
}));

export const workoutPlansRelations = relations(workoutPlans, ({ one, many }) => ({
  user: one(userProfiles, {
    fields: [workoutPlans.userUid],
    references: [userProfiles.uid],
  }),
  dailyWorkouts: many(dailyWorkouts),
}));

export const dailyWorkoutsRelations = relations(dailyWorkouts, ({ one }) => ({
  plan: one(workoutPlans, {
    fields: [dailyWorkouts.planId],
    references: [workoutPlans.id],
  }),
  user: one(userProfiles, {
    fields: [dailyWorkouts.userUid],
    references: [userProfiles.uid],
  }),
}));

export const userStreaksRelations = relations(userStreaks, ({ one }) => ({
  user: one(userProfiles, {
    fields: [userStreaks.userUid],
    references: [userProfiles.uid],
  }),
}));
