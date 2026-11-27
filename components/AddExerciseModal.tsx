'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import type { MuscleGroup, WorkoutMode } from '@/lib/types';
import { useVigor } from '@/lib/vigor-context';

const MUSCLE_GROUPS: MuscleGroup[] = [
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

interface AddExerciseModalProps {
  open: boolean;
  onClose: () => void;
  dayIndex: number;
  mode: WorkoutMode;
}

export function AddExerciseModal({ open, onClose, dayIndex, mode }: AddExerciseModalProps) {
  const { profile, addExercise } = useVigor();
  const [name, setName] = useState('');
  const [muscleGroup, setMuscleGroup] = useState<MuscleGroup>('Peito');
  const [setsCount, setSetsCount] = useState(3);
  const [weightDisplay, setWeightDisplay] = useState(20);
  const [reps, setReps] = useState(12);
  const [restSeconds, setRestSeconds] = useState<number>(profile.defaultRestSeconds);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Informe o nome do exercício para adicionar.');
      return;
    }
    addExercise(dayIndex, mode, {
      name,
      muscleGroup,
      setsCount,
      weightDisplay,
      reps,
      restSeconds,
      note,
    });
    setName('');
    setNote('');
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-exercise-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#222a3d] border border-white/[0.12] p-5 sm:p-6 max-h-[90vh] overflow-y-auto">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#475569] sm:hidden" />

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#94A3B8]">
              Rotina {mode === 'academia' ? 'Academia' : 'Casa'}
            </p>
            <h2 id="add-exercise-title" className="font-display text-xl font-bold text-[#dae2fd]">
              Adicionar Exercício
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-full bg-[#171f33] text-[#dae2fd] hover:bg-[#2d3449] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="ex-name" className="block text-xs font-semibold text-[#c2cab0] mb-1.5">
              Nome do exercício
            </label>
            <input
              id="ex-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="Ex.: Remada Unilateral com Halter"
              className="w-full min-h-[48px] rounded-lg border border-[#334155] bg-[#0b1326] px-3.5 text-sm text-[#dae2fd] placeholder:text-[#64748b] focus:border-[#A3E635] focus:outline-none"
            />
            {error && <p className="mt-1 text-xs font-medium text-[#ffb4ab]">{error}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ex-muscle"
                className="block text-xs font-semibold text-[#c2cab0] mb-1.5"
              >
                Grupo muscular
              </label>
              <select
                id="ex-muscle"
                value={muscleGroup}
                onChange={(e) => setMuscleGroup(e.target.value as MuscleGroup)}
                className="w-full min-h-[48px] rounded-lg border border-[#334155] bg-[#0b1326] px-3 text-sm text-[#dae2fd] focus:border-[#A3E635] focus:outline-none"
              >
                {MUSCLE_GROUPS.map((group) => (
                  <option key={group} value={group}>
                    {group}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ex-rest" className="block text-xs font-semibold text-[#c2cab0] mb-1.5">
                Descanso padrão (seg)
              </label>
              <select
                id="ex-rest"
                value={restSeconds}
                onChange={(e) => setRestSeconds(Number(e.target.value))}
                className="w-full min-h-[48px] rounded-lg border border-[#334155] bg-[#0b1326] px-3 font-mono-tabular text-sm text-[#dae2fd] focus:border-[#A3E635] focus:outline-none"
              >
                <option value={45}>45s</option>
                <option value={60}>60s</option>
                <option value={90}>90s</option>
                <option value={120}>120s</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="ex-sets" className="block text-xs font-semibold text-[#c2cab0] mb-1.5">
                Séries
              </label>
              <input
                id="ex-sets"
                type="number"
                inputMode="numeric"
                min={1}
                max={8}
                value={setsCount}
                onChange={(e) => setSetsCount(Math.max(1, parseInt(e.target.value || '1', 10)))}
                className="w-full min-h-[48px] rounded-lg border border-[#334155] bg-[#0b1326] px-3 font-mono-tabular text-sm text-[#dae2fd] focus:border-[#A3E635] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ex-weight"
                className="block text-xs font-semibold text-[#c2cab0] mb-1.5"
              >
                Carga ({profile.unit})
              </label>
              <input
                id="ex-weight"
                type="number"
                inputMode="decimal"
                step="0.5"
                min={0}
                value={weightDisplay}
                onChange={(e) => setWeightDisplay(Math.max(0, parseFloat(e.target.value || '0')))}
                className="w-full min-h-[48px] rounded-lg border border-[#334155] bg-[#0b1326] px-3 font-mono-tabular text-sm text-[#dae2fd] focus:border-[#A3E635] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ex-reps" className="block text-xs font-semibold text-[#c2cab0] mb-1.5">
                Repetições
              </label>
              <input
                id="ex-reps"
                type="number"
                inputMode="numeric"
                min={1}
                value={reps}
                onChange={(e) => setReps(Math.max(1, parseInt(e.target.value || '1', 10)))}
                className="w-full min-h-[48px] rounded-lg border border-[#334155] bg-[#0b1326] px-3 font-mono-tabular text-sm text-[#dae2fd] focus:border-[#A3E635] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ex-note" className="block text-xs font-semibold text-[#c2cab0] mb-1.5">
              Observação técnica (opcional)
            </label>
            <input
              id="ex-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex.: Pausa de 1s no pico de contração"
              className="w-full min-h-[48px] rounded-lg border border-[#334155] bg-[#0b1326] px-3.5 text-sm text-[#dae2fd] placeholder:text-[#64748b] focus:border-[#A3E635] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] rounded-full border border-[#334155] px-5 text-sm font-semibold text-[#dae2fd] hover:bg-[#171f33] transition-colors whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[48px] rounded-full bg-[#A3E635] px-6 text-sm font-bold text-[#0F172A] hover:opacity-95 active:scale-[0.98] transition-all whitespace-nowrap"
            >
              Salvar na Rotina
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
