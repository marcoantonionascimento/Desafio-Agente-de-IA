'use client';

import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  CircleSlash,
  Clock,
  Plus,
  Timer,
  Trash2,
} from 'lucide-react';
import type { ExerciseItem, ExerciseStatus } from '@/lib/types';
import { kgToDisplay } from '@/lib/units';
import { useVigor } from '@/lib/vigor-context';

interface ExerciseCardProps {
  dayIndex: number;
  exercise: ExerciseItem;
  defaultExpanded?: boolean;
}

const STATUS_OPTIONS: Array<{ value: ExerciseStatus; label: string }> = [
  { value: 'concluido', label: 'Concluído' },
  { value: 'parcial', label: 'Parcial' },
  { value: 'pulado', label: 'Pulado' },
];

export function ExerciseCard({
  dayIndex,
  exercise,
  defaultExpanded = false,
}: ExerciseCardProps) {
  const {
    profile,
    setExerciseStatus,
    updateSetWeight,
    updateSetReps,
    toggleSetComplete,
    addSet,
    removeSet,
    removeExercise,
    startRestTimer,
  } = useVigor();

  const [expanded, setExpanded] = useState(defaultExpanded);

  const completedCount = exercise.sets.filter((s) => s.completed).length;
  const totalCount = exercise.sets.length;
  const isCompleted = exercise.status === 'concluido';
  const isPartial = exercise.status === 'parcial';
  const isSkipped = exercise.status === 'pulado';

  const statusText = isCompleted
    ? 'Concluído'
    : isPartial
    ? `Parcial · ${completedCount}/${totalCount} séries`
    : isSkipped
    ? 'Pulado'
    : 'Pendente';

  return (
    <article
      className={`rounded-2xl bg-[#171f33] p-4 sm:p-5 transition-colors ${
        isCompleted
          ? 'border-[1.5px] border-[#A3E635]'
          : isPartial
          ? 'border-[1.5px] border-[#F59E0B]'
          : isSkipped
          ? 'border border-[#475569]/60 opacity-80'
          : 'border border-white/[0.08]'
      }`}
    >
      {/* Card Header */}
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex-1 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635] rounded-lg"
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#94A3B8]">
            <span>{exercise.muscleGroup}</span>
            <span aria-hidden="true">·</span>
            <span>{exercise.mode === 'academia' ? 'Academia' : 'Casa'}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {totalCount} séries × {exercise.repsOrDuration}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{exercise.restSeconds}s descanso</span>
          </div>

          <h3 className="mt-1 font-display text-lg font-semibold leading-snug text-[#dae2fd] text-balance">
            {exercise.name}
          </h3>

          <div className="mt-1.5 flex items-center gap-2 text-xs font-semibold">
            <span
              className={
                isCompleted
                  ? 'text-[#A3E635]'
                  : isPartial
                  ? 'text-[#F59E0B]'
                  : isSkipped
                  ? 'text-[#ffb4ab]'
                  : 'text-[#94A3B8]'
              }
            >
              {statusText}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-label={expanded ? `Recolher ${exercise.name}` : `Expandir ${exercise.name}`}
          className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-xl bg-[#131b2e] border border-white/[0.06] text-[#dae2fd] hover:bg-[#222a3d] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635]"
        >
          {expanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
        </button>
      </div>

      {/* Explicit Status Action Bar: Concluído / Parcial / Pulado */}
      <div
        role="group"
        aria-label={`Marcar status de ${exercise.name}`}
        className="mt-3.5 grid grid-cols-3 gap-2"
      >
        {STATUS_OPTIONS.map((opt) => {
          const active = exercise.status === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() =>
                setExerciseStatus(
                  dayIndex,
                  exercise.id,
                  active ? 'pendente' : opt.value
                )
              }
              aria-pressed={active}
              className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full px-3 text-xs font-bold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635] ${
                active && opt.value === 'concluido'
                  ? 'bg-[#A3E635] text-[#0F172A]'
                  : active && opt.value === 'parcial'
                  ? 'bg-[#F59E0B] text-[#0F172A]'
                  : active && opt.value === 'pulado'
                  ? 'bg-[#334155] text-[#ffb4ab] border border-[#ffb4ab]/40'
                  : 'bg-[#131b2e] text-[#94A3B8] border border-white/[0.06] hover:text-[#dae2fd] hover:bg-[#222a3d]'
              }`}
            >
              {opt.value === 'concluido' && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
              {opt.value === 'parcial' && <Clock className="h-3.5 w-3.5" aria-hidden="true" />}
              {opt.value === 'pulado' && <CircleSlash className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      {/* Expandable Set List */}
      {expanded && (
        <div className="mt-4 pt-4 border-t border-white/[0.08]">
          {exercise.note && (
            <p className="mb-4 text-xs sm:text-sm leading-relaxed text-[#94A3B8]">
              {exercise.note}
            </p>
          )}

          {/* Column headers */}
          <div className="grid grid-cols-[44px_1fr_1fr_48px] items-center gap-2 px-1 pb-2 text-xs font-semibold text-[#94A3B8]">
            <span>Série</span>
            <span>Carga ({profile.unit})</span>
            <span>Reps</span>
            <span className="text-center">Feito</span>
          </div>

          <div className="space-y-2">
            {exercise.sets.map((set, idx) => {
              const displayWeight = kgToDisplay(set.weightKg, profile.unit);
              return (
                <div
                  key={set.id}
                  className={`grid grid-cols-[44px_1fr_1fr_48px] items-center gap-2 min-h-[52px] rounded-xl px-1.5 py-1 transition-colors ${
                    set.completed ? 'bg-[#A3E635]/[0.08]' : 'bg-[#131b2e]'
                  }`}
                >
                  <div className="flex items-center justify-center">
                    <span
                      className={`font-mono-tabular text-sm font-bold ${
                        set.completed ? 'text-[#A3E635]' : 'text-[#94A3B8]'
                      }`}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  </div>

                  {/* Weight input */}
                  <div className="relative">
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.5"
                      min="0"
                      aria-label={`Carga da série ${idx + 1} de ${exercise.name} em ${profile.unit}`}
                      value={displayWeight === 0 ? '' : displayWeight}
                      placeholder="0"
                      onChange={(e) => {
                        const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                        updateSetWeight(dayIndex, exercise.id, set.id, val);
                      }}
                      className="w-full min-h-[48px] rounded-lg border border-[#334155] bg-[#0b1326] px-3 pr-9 font-mono-tabular text-sm font-semibold text-[#dae2fd] placeholder:text-[#64748b] focus:border-[#A3E635] focus:outline-none transition-colors"
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-[#94A3B8]">
                      {profile.unit}
                    </span>
                  </div>

                  {/* Reps input */}
                  <div className="relative">
                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      aria-label={`Repetições da série ${idx + 1} de ${exercise.name}`}
                      value={set.reps === 0 ? '' : set.reps}
                      placeholder="0"
                      onChange={(e) => {
                        const val = e.target.value === '' ? 0 : parseInt(e.target.value, 10);
                        updateSetReps(dayIndex, exercise.id, set.id, val);
                      }}
                      className="w-full min-h-[48px] rounded-lg border border-[#334155] bg-[#0b1326] px-3 pr-10 font-mono-tabular text-sm font-semibold text-[#dae2fd] placeholder:text-[#64748b] focus:border-[#A3E635] focus:outline-none transition-colors"
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-[#94A3B8]">
                      rep
                    </span>
                  </div>

                  {/* Tactile 48x48 check button */}
                  <button
                    type="button"
                    onClick={() => toggleSetComplete(dayIndex, exercise.id, set.id)}
                    aria-pressed={set.completed}
                    aria-label={
                      set.completed
                        ? `Desmarcar série ${idx + 1} de ${exercise.name}`
                        : `Concluir série ${idx + 1} de ${exercise.name}`
                    }
                    className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635] active:scale-[0.96] transition-transform"
                  >
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-md border transition-colors ${
                        set.completed
                          ? 'border-[#A3E635] bg-[#A3E635] text-[#0F172A]'
                          : 'border-[#475569] bg-[#0b1326] text-transparent hover:border-[#94A3B8]'
                      }`}
                    >
                      <Check className="h-4 w-4 stroke-[3]" aria-hidden="true" />
                    </span>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Exercise footer actions */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => addSet(dayIndex, exercise.id)}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-[#334155] bg-[#131b2e] px-3.5 text-xs font-semibold text-[#dae2fd] hover:bg-[#222a3d] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635]"
              >
                <Plus className="h-3.5 w-3.5 text-[#A3E635]" aria-hidden="true" />
                <span>Série</span>
              </button>

              {exercise.sets.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    removeSet(
                      dayIndex,
                      exercise.id,
                      exercise.sets[exercise.sets.length - 1].id
                    )
                  }
                  className="min-h-[44px] inline-flex items-center gap-1 rounded-full border border-white/[0.06] px-3 text-xs font-medium text-[#94A3B8] hover:text-[#ffb4ab] hover:bg-[#222a3d] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635]"
                >
                  <span>Remover última</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => startRestTimer(exercise.restSeconds, exercise.name)}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-[#222a3d] px-3.5 text-xs font-semibold text-[#F59E0B] hover:bg-[#2d3449] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
              >
                <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Descansar {exercise.restSeconds}s</span>
              </button>

              <button
                type="button"
                onClick={() => removeExercise(dayIndex, exercise.id)}
                aria-label={`Excluir exercício ${exercise.name}`}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full text-[#94A3B8] hover:bg-[#222a3d] hover:text-[#ffb4ab] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
