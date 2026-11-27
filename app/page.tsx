'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Flame,
  Home,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { AddExerciseModal } from '@/components/AddExerciseModal';
import { ExerciseCard } from '@/components/ExerciseCard';
import { ProgressRing } from '@/components/ProgressRing';
import { RestTimerPanel } from '@/components/RestTimerPanel';
import type { DayReplanContext, MuscleGroup } from '@/lib/types';
import {
  GOAL_LABELS,
  LEVEL_LABELS,
  formatDurationMinutes,
  formatVolume,
} from '@/lib/units';
import { useVigor } from '@/lib/vigor-context';

export default function DashboardPage() {
  const {
    profile,
    days,
    sessions,
    selectedDayIndex,
    lastReplanSummary,
    aiBusy,
    aiError,
    clearAiError,
    weeklyCompletedDays,
    streakCount,
    longestStreak,
    lastCompletedSession,
    dismissCompletionBanner,
    setSelectedDayIndex,
    updateDayFeedback,
    finishWorkoutDay,
    resetDayProgress,
    generateAiRoutine,
    replanWorkout,
  } = useVigor();

  const [muscleFilter, setMuscleFilter] = useState<'Todos' | MuscleGroup>('Todos');
  const [addModalOpen, setAddModalOpen] = useState(false);

  const activeDay = days[selectedDayIndex] ?? days[0];
  const exercises = activeDay?.exercises ?? [];

  const availableGroups = useMemo(() => {
    const groups = new Set<MuscleGroup>();
    exercises.forEach((ex) => groups.add(ex.muscleGroup));
    return Array.from(groups);
  }, [exercises]);

  const effectiveFilter =
    muscleFilter !== 'Todos' && !availableGroups.includes(muscleFilter)
      ? 'Todos'
      : muscleFilter;

  const filteredExercises = useMemo(() => {
    if (effectiveFilter === 'Todos') return exercises;
    return exercises.filter((ex) => ex.muscleGroup === effectiveFilter);
  }, [exercises, effectiveFilter]);

  const hasSkippedOrPartial = useMemo(
    () => exercises.some((ex) => ex.status === 'pulado' || ex.status === 'parcial'),
    [exercises]
  );

  const { totalSets, completedSets, sessionVolumeKg, dayProgressPercent } = useMemo(() => {
    let total = 0;
    let done = 0;
    let vol = 0;
    let exerciseWeightedDone = 0;

    for (const ex of exercises) {
      for (const s of ex.sets) {
        total += 1;
        if (s.completed || ex.status === 'concluido') {
          done += 1;
          vol += s.weightKg * s.reps;
        }
      }
      if (ex.status === 'concluido') exerciseWeightedDone += 1;
      else if (ex.status === 'parcial') exerciseWeightedDone += 0.5;
    }

    const pct =
      exercises.length > 0
        ? Math.round((exerciseWeightedDone / exercises.length) * 100)
        : 0;

    return {
      totalSets: total,
      completedSets: done,
      sessionVolumeKg: vol,
      dayProgressPercent: pct,
    };
  }, [exercises]);

  const weeklyGoalTarget = Math.max(1, profile.trainingDays.length);
  const weeklyProgressPercent = Math.min(
    100,
    Math.round((weeklyCompletedDays / weeklyGoalTarget) * 100)
  );

  const completedDayIndices = useMemo(() => {
    const set = new Set<number>();
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    for (const s of sessions) {
      if (new Date(s.dateIso).getTime() >= sevenDaysAgo) {
        set.add(s.dayIndex);
      }
    }
    return set;
  }, [sessions]);

  const handleSelectDay = (dayIdx: number) => {
    setMuscleFilter('Todos');
    setSelectedDayIndex(dayIdx);
  };

  const handleQuickReplan = async (ctx: DayReplanContext) => {
    await replanWorkout(ctx);
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-5 sm:pt-8 space-y-6">
      {/* Top Overview Band */}
      <section className="rounded-2xl bg-[#171f33] border border-white/[0.08] p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          {/* Left: Athlete Greeting, Focus Title & Metadata */}
          <div className="space-y-3 min-w-0">
            <div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-[#94A3B8]">
                <span>Olá, {profile.name}</span>
                <span aria-hidden="true">·</span>
                <span>{GOAL_LABELS[profile.goal]}</span>
                <span aria-hidden="true">·</span>
                <span>{LEVEL_LABELS[profile.level]}</span>
                <span aria-hidden="true">·</span>
                <span>{activeDay.dayName}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">~{activeDay.estimatedMinutes} min</span>
              </div>

              <h1 className="mt-1.5 font-display text-2xl sm:text-3xl lg:text-[34px] font-extrabold tracking-tight leading-tight text-[#dae2fd] text-balance">
                {activeDay.focusTitle}
              </h1>

              {activeDay.isMinimumViable && (
                <p className="mt-1.5 text-xs font-semibold text-[#F59E0B]">
                  Sessão mínima viável ativa — mantenha sua sequência sem sobrecarga
                </p>
              )}
            </div>

            {/* One-Click Context Actions ("Hoje vou treinar em Casa" / "Academia" / "15 min") */}
            <div className="pt-1 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => handleQuickReplan('casa')}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-full px-4 text-xs sm:text-sm font-bold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635] disabled:opacity-60 ${
                  activeDay.mode === 'casa' && !activeDay.isMinimumViable
                    ? 'bg-[#A3E635] text-[#0F172A]'
                    : 'bg-[#0b1326] text-[#dae2fd] border border-white/[0.1] hover:bg-[#222a3d]'
                }`}
              >
                <Home className="h-4 w-4" aria-hidden="true" />
                <span>Hoje vou treinar em Casa</span>
              </button>

              <button
                type="button"
                disabled={aiBusy}
                onClick={() => handleQuickReplan('academia')}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-full px-4 text-xs sm:text-sm font-bold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635] disabled:opacity-60 ${
                  activeDay.mode === 'academia' && !activeDay.isMinimumViable
                    ? 'bg-[#A3E635] text-[#0F172A]'
                    : 'bg-[#0b1326] text-[#dae2fd] border border-white/[0.1] hover:bg-[#222a3d]'
                }`}
              >
                <Building2 className="h-4 w-4" aria-hidden="true" />
                <span>Hoje vou à Academia</span>
              </button>

              <button
                type="button"
                disabled={aiBusy}
                onClick={() => handleQuickReplan('express_15min')}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-full px-4 text-xs sm:text-sm font-bold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] disabled:opacity-60 ${
                  activeDay.isMinimumViable
                    ? 'bg-[#F59E0B] text-[#0F172A]'
                    : 'bg-[#0b1326] text-[#F59E0B] border border-[#F59E0B]/40 hover:bg-[#222a3d]'
                }`}
              >
                <Clock className="h-4 w-4" aria-hidden="true" />
                <span>Só tenho 15 min hoje</span>
              </button>
            </div>
          </div>

          {/* Right: Weekly Goal Ring + Streak + Session Volume */}
          <div className="grid grid-cols-3 sm:flex sm:items-center gap-4 sm:gap-6 pt-4 lg:pt-0 border-t lg:border-t-0 border-white/[0.08] shrink-0">
            <div className="flex items-center gap-3">
              <ProgressRing
                value={weeklyProgressPercent}
                size={68}
                strokeWidth={6}
                label={`${weeklyCompletedDays}/${weeklyGoalTarget}`}
                sublabel="sem."
              />
              <div className="hidden sm:block">
                <p className="text-xs text-[#94A3B8]">Meta semanal</p>
                <p className="font-display text-sm font-bold text-[#dae2fd] tabular-nums">
                  {weeklyProgressPercent}% concluída
                </p>
              </div>
            </div>

            <div className="h-10 w-px bg-white/[0.08] hidden sm:block" aria-hidden="true" />

            <div>
              <p className="text-xs text-[#94A3B8]">Sequência</p>
              <div className="mt-1 flex items-center gap-1.5">
                <Flame
                  className={`h-5 w-5 shrink-0 ${
                    weeklyProgressPercent >= 100 ? 'text-[#A3E635]' : 'text-[#F59E0B]'
                  }`}
                  aria-hidden="true"
                />
                <span className="font-mono-tabular text-lg sm:text-xl font-bold text-[#dae2fd]">
                  {streakCount}d
                </span>
              </div>
              {longestStreak > 0 && (
                <p className="text-[11px] text-[#94A3B8] font-mono-tabular">
                  Recorde: {longestStreak}d
                </p>
              )}
            </div>

            <div className="h-10 w-px bg-white/[0.08] hidden sm:block" aria-hidden="true" />

            <div>
              <p className="text-xs text-[#94A3B8]">Volume hoje</p>
              <p className="mt-1 font-mono-tabular text-lg sm:text-xl font-bold text-[#dae2fd]">
                {formatVolume(sessionVolumeKg, profile.unit)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* AI Busy / Summary / Error Feedback */}
      {aiBusy && (
        <div
          role="status"
          className="rounded-2xl border border-[#F59E0B]/50 bg-[#171f33] p-4 flex items-center gap-3"
        >
          <Loader2 className="h-5 w-5 animate-spin text-[#F59E0B] shrink-0" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#dae2fd]">
            Replanejando seus treinos com o Gemini respeitando seu contexto e tempo disponível...
          </p>
        </div>
      )}

      {aiError && (
        <div
          role="alert"
          className="rounded-2xl border border-[#ffb4ab]/40 bg-[#93000a]/25 p-4 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-[#ffb4ab] shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-sm text-[#ffdad6]">{aiError}</p>
          </div>
          <button
            type="button"
            onClick={clearAiError}
            className="min-h-[40px] rounded-full border border-[#ffb4ab]/30 px-3 text-xs font-semibold text-[#ffdad6]"
          >
            Fechar
          </button>
        </div>
      )}

      {lastReplanSummary && !aiBusy && (
        <div className="rounded-2xl border border-[#A3E635]/40 bg-[#171f33] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Sparkles className="h-4 w-4 text-[#A3E635] shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-xs sm:text-sm text-[#dae2fd]">{lastReplanSummary}</p>
          </div>
          <button
            type="button"
            disabled={aiBusy}
            onClick={() => void generateAiRoutine()}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full border border-[#334155] bg-[#131b2e] px-3.5 text-xs font-semibold text-[#dae2fd] hover:bg-[#222a3d] whitespace-nowrap shrink-0"
          >
            <Wand2 className="h-3.5 w-3.5 text-[#A3E635]" aria-hidden="true" />
            <span>Gerar Nova Semana IA</span>
          </button>
        </div>
      )}

      {/* Horizontal 7-Day Selector */}
      <section aria-label="Dias da semana">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {days.map((day) => {
            const isSelected = day.dayIndex === activeDay.dayIndex;
            const isDoneThisWeek = completedDayIndices.has(day.dayIndex);
            return (
              <button
                key={day.dayIndex}
                type="button"
                onClick={() => handleSelectDay(day.dayIndex)}
                aria-pressed={isSelected}
                className={`min-h-[56px] min-w-[76px] flex-1 rounded-xl px-3 py-2 flex flex-col items-center justify-center gap-1 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635] ${
                  isSelected
                    ? 'bg-[#A3E635] text-[#0F172A]'
                    : 'bg-[#171f33] text-[#dae2fd] border border-white/[0.08] hover:bg-[#222a3d]'
                }`}
              >
                <div className="flex items-center gap-1">
                  <span className="font-display text-sm font-bold">{day.shortDay}</span>
                  {isDoneThisWeek && (
                    <CheckCircle2
                      className={`h-3.5 w-3.5 ${
                        isSelected ? 'text-[#0F172A]' : 'text-[#A3E635]'
                      }`}
                      aria-label="Concluído na semana"
                    />
                  )}
                </div>
                <span
                  className={`text-[11px] font-medium ${
                    isSelected ? 'text-[#0F172A]/80' : 'text-[#94A3B8]'
                  }`}
                >
                  {day.isRestDay ? 'Leve' : day.mode === 'academia' ? 'Acad.' : 'Casa'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Muscle Group Filter Bar & Replan / Add Exercise Actions */}
      <section className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div
          role="group"
          aria-label="Filtrar por grupo muscular"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 md:pb-0"
        >
          <button
            type="button"
            onClick={() => setMuscleFilter('Todos')}
            className={`min-h-[44px] rounded-full px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635] ${
              effectiveFilter === 'Todos'
                ? 'bg-[#A3E635] text-[#0F172A]'
                : 'bg-[#171f33] text-[#94A3B8] border border-white/[0.08] hover:text-[#dae2fd]'
            }`}
          >
            Todos ({exercises.length})
          </button>

          {availableGroups.map((group) => (
            <button
              key={group}
              type="button"
              onClick={() => setMuscleFilter(group)}
              className={`min-h-[44px] rounded-full px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635] ${
                effectiveFilter === group
                  ? 'bg-[#A3E635] text-[#0F172A]'
                  : 'bg-[#171f33] text-[#94A3B8] border border-white/[0.08] hover:text-[#dae2fd]'
              }`}
            >
              {group}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={aiBusy}
            onClick={() => void generateAiRoutine()}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full border border-[#A3E635]/40 bg-[#171f33] px-4 text-xs font-bold text-[#dae2fd] hover:bg-[#222a3d] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635] disabled:opacity-60"
          >
            <Wand2 className="h-3.5 w-3.5 text-[#A3E635]" aria-hidden="true" />
            <span>Gerar Rotina IA</span>
          </button>

          <button
            type="button"
            disabled={aiBusy}
            onClick={() => handleQuickReplan('replan_skipped')}
            className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full px-4 text-xs font-bold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] disabled:opacity-60 ${
              hasSkippedOrPartial
                ? 'bg-[#F59E0B] text-[#0F172A]'
                : 'border border-[#334155] bg-[#171f33] text-[#dae2fd] hover:bg-[#222a3d]'
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Replanejar Restante</span>
          </button>

          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full border border-[#334155] bg-[#171f33] px-4 text-xs font-semibold text-[#dae2fd] hover:bg-[#222a3d] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635]"
          >
            <Plus className="h-4 w-4 text-[#A3E635]" aria-hidden="true" />
            <span>Adicionar Exercício</span>
          </button>
        </div>
      </section>

      {/* Main 2-Column Execution Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">
          {lastCompletedSession && (
            <div
              role="status"
              className="rounded-2xl border-[1.5px] border-[#A3E635] bg-[#171f33] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <Sparkles className="h-5 w-5 text-[#A3E635] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-base font-bold text-[#dae2fd]">
                    Treino registrado e sequência atualizada
                  </h2>
                  <p className="mt-0.5 text-xs sm:text-sm text-[#94A3B8] tabular-nums">
                    {lastCompletedSession.completedSets}/{lastCompletedSession.totalSets} séries ·{' '}
                    {formatVolume(lastCompletedSession.totalVolumeKg, profile.unit)} ·{' '}
                    {formatDurationMinutes(lastCompletedSession.durationSeconds)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href="/perfil"
                  className="min-h-[44px] inline-flex items-center rounded-full bg-[#A3E635] px-4 text-xs font-bold text-[#0F172A] whitespace-nowrap"
                >
                  Ver Perfil
                </Link>
                <button
                  type="button"
                  onClick={dismissCompletionBanner}
                  className="min-h-[44px] rounded-full border border-[#334155] px-4 text-xs font-semibold text-[#dae2fd] hover:bg-[#222a3d] whitespace-nowrap"
                >
                  Fechar
                </button>
              </div>
            </div>
          )}

          {/* Exercise Cards */}
          {filteredExercises.length === 0 ? (
            <div className="rounded-2xl bg-[#171f33] border border-white/[0.08] p-8 text-center">
              <p className="font-display text-base font-semibold text-[#dae2fd]">
                Nenhum exercício neste filtro
              </p>
              <p className="mt-1 text-sm text-[#94A3B8]">
                Adicione um exercício manual ou gere uma rotina completa no seu perfil.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                {effectiveFilter !== 'Todos' && (
                  <button
                    type="button"
                    onClick={() => setMuscleFilter('Todos')}
                    className="min-h-[48px] rounded-full border border-[#334155] px-5 text-sm font-semibold text-[#dae2fd] hover:bg-[#222a3d]"
                  >
                    Mostrar todos
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAddModalOpen(true)}
                  className="min-h-[48px] rounded-full bg-[#A3E635] px-5 text-sm font-bold text-[#0F172A]"
                >
                  Adicionar Exercício
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredExercises.map((exercise, idx) => (
                <ExerciseCard
                  key={`${activeDay.dayIndex}-${exercise.id}`}
                  dayIndex={activeDay.dayIndex}
                  exercise={exercise}
                  defaultExpanded={idx === 0}
                />
              ))}
            </div>
          )}

          {/* Daily Feedback & Finish / Reset Day Action Row */}
          {exercises.length > 0 && (
            <div className="pt-2 space-y-3">
              <div className="rounded-2xl bg-[#171f33] border border-white/[0.08] p-4">
                <label
                  htmlFor="daily-feedback-input"
                  className="block text-xs font-semibold text-[#c2cab0] mb-1.5"
                >
                  Feedback do dia (como você se sentiu, energia ou observações)
                </label>
                <input
                  id="daily-feedback-input"
                  type="text"
                  maxLength={600}
                  value={activeDay.feedbackDiario ?? ''}
                  onChange={(e) => updateDayFeedback(activeDay.dayIndex, e.target.value)}
                  placeholder="Ex.: Boa energia hoje, consegui progredir carga no supino..."
                  className="w-full min-h-[48px] rounded-lg border border-[#334155] bg-[#0b1326] px-3.5 text-sm text-[#dae2fd] placeholder:text-[#64748B] focus:border-[#A3E635] focus:outline-none"
                />
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    void finishWorkoutDay(activeDay.dayIndex, activeDay.feedbackDiario)
                  }
                  className="flex-1 min-h-[52px] inline-flex items-center justify-center gap-2 rounded-full bg-[#A3E635] px-6 text-sm font-bold text-[#0F172A] hover:opacity-95 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ccff80]"
                >
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  <span>Concluir Treino do Dia ({dayProgressPercent}%)</span>
                </button>

                <button
                  type="button"
                  onClick={() => resetDayProgress(activeDay.dayIndex)}
                  className="min-h-[52px] inline-flex items-center justify-center gap-2 rounded-full border border-[#334155] bg-[#171f33] px-5 text-sm font-semibold text-[#dae2fd] hover:bg-[#222a3d] active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635]"
                >
                  <RotateCcw className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                  <span>Reiniciar Dia</span>
                </button>
              </div>
            </div>
          )}

          {/* Mobile Rest Timer Panel */}
          <div className="lg:hidden pt-2">
            <RestTimerPanel />
          </div>
        </div>

        {/* Right Sticky Column (Desktop): Rest Timer + Day Progress Summary */}
        <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-24 space-y-5">
          <RestTimerPanel />

          <section className="rounded-2xl bg-[#171f33] border border-white/[0.08] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#dae2fd]">
                Resumo da Sessão
              </h2>
              <span className="font-mono-tabular text-xs font-bold text-[#A3E635]">
                {dayProgressPercent}%
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[#2d3449]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  dayProgressPercent >= 100 ? 'bg-[#A3E635]' : 'bg-[#F59E0B]'
                }`}
                style={{ width: `${dayProgressPercent}%` }}
              />
            </div>

            <dl className="divide-y divide-white/[0.06] text-sm">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#94A3B8]">Ambiente ativo</dt>
                <dd className="font-semibold text-[#dae2fd]">
                  {activeDay.mode === 'academia' ? 'Academia' : 'Casa'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#94A3B8]">Status do dia</dt>
                <dd className="font-semibold text-[#dae2fd]">
                  {activeDay.status === 'concluido'
                    ? 'Concluído'
                    : activeDay.status === 'parcial'
                    ? 'Parcial'
                    : activeDay.status === 'pulado'
                    ? 'Pulado'
                    : activeDay.status === 'em_andamento'
                    ? 'Em andamento'
                    : 'Pendente'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#94A3B8]">Exercícios</dt>
                <dd className="font-mono-tabular font-semibold text-[#dae2fd]">
                  {exercises.length}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#94A3B8]">Séries registradas</dt>
                <dd className="font-mono-tabular font-semibold text-[#dae2fd]">
                  {completedSets} / {totalSets}
                </dd>
              </div>
              <div className="flex items-center justify-between pt-2.5">
                <dt className="text-[#94A3B8]">Volume movimentado</dt>
                <dd className="font-mono-tabular font-semibold text-[#A3E635]">
                  {formatVolume(sessionVolumeKg, profile.unit)}
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>

      <AddExerciseModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        dayIndex={activeDay.dayIndex}
        mode={activeDay.mode}
      />
    </div>
  );
}
