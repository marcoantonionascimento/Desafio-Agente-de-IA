'use client';

import { Pause, Play, RotateCcw, Timer, Volume2, VolumeX } from 'lucide-react';
import { formatClock } from '@/lib/units';
import { useVigor } from '@/lib/vigor-context';

const PRESETS = [45, 60, 90, 120] as const;

export function RestTimerPanel() {
  const {
    timer,
    profile,
    startRestTimer,
    pauseResumeTimer,
    adjustTimer,
    skipTimer,
    updateUserProfile,
  } = useVigor();

  const displaySeconds =
    timer.active || timer.justFinished ? timer.remainingSeconds : profile.defaultRestSeconds;
  const totalSeconds =
    timer.active || timer.justFinished ? timer.totalSeconds : profile.defaultRestSeconds;
  const progress =
    totalSeconds > 0 ? Math.max(0, Math.min(100, (displaySeconds / totalSeconds) * 100)) : 0;

  const isRunning = timer.active && !timer.paused;
  const isFinished = timer.justFinished;

  return (
    <section
      aria-label="Cronômetro de descanso"
      className={`rounded-2xl bg-[#171f33] p-5 transition-colors ${
        isFinished
          ? 'border-[1.5px] border-[#A3E635]'
          : isRunning
          ? 'border-[1.5px] border-[#F59E0B]'
          : 'border border-white/[0.08]'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Timer
            className={`h-5 w-5 shrink-0 ${
              isFinished ? 'text-[#A3E635]' : isRunning ? 'text-[#F59E0B]' : 'text-[#94A3B8]'
            }`}
            aria-hidden="true"
          />
          <h2 className="font-display text-base font-semibold text-[#dae2fd] truncate">
            Timer de Descanso
          </h2>
        </div>

        <button
          type="button"
          onClick={() => void updateUserProfile({ soundEnabled: !profile.soundEnabled })}
          aria-label={profile.soundEnabled ? 'Silenciar alerta sonoro' : 'Ativar alerta sonoro'}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#94A3B8] hover:bg-[#222a3d] hover:text-[#dae2fd] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635]"
        >
          {profile.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        </button>
      </div>

      {/* Status + exercise context */}
      <p className="mt-1 text-xs text-[#94A3B8] truncate">
        {isFinished
          ? 'Descanso finalizado — pronto para a próxima série'
          : timer.exerciseName
          ? `Após: ${timer.exerciseName}`
          : 'Inicia automaticamente ao concluir uma série'}
      </p>

      {/* Main countdown readout + linear progress */}
      <div className="mt-4 flex items-baseline justify-between gap-4">
        <div
          className={`font-mono-tabular text-4xl font-extrabold tracking-tight ${
            isFinished
              ? 'text-[#A3E635]'
              : isRunning
              ? 'text-[#F59E0B]'
              : 'text-[#dae2fd]'
          }`}
        >
          {formatClock(displaySeconds)}
        </div>

        <div className="text-right text-xs font-medium text-[#94A3B8]">
          {isFinished
            ? 'Concluído'
            : isRunning
            ? 'Em contagem'
            : timer.paused
            ? 'Pausado'
            : `Padrão ${profile.defaultRestSeconds}s`}
        </div>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#2d3449]">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            isFinished ? 'bg-[#A3E635]' : isRunning || timer.paused ? 'bg-[#F59E0B]' : 'bg-[#64748b]'
          }`}
          style={{ width: `${isFinished ? 100 : timer.active ? progress : 0}%` }}
        />
      </div>

      {/* Preset buttons */}
      <div className="mt-4 grid grid-cols-4 gap-2">
        {PRESETS.map((sec) => {
          const isCurrentPreset =
            (timer.active && timer.totalSeconds === sec) ||
            (!timer.active && profile.defaultRestSeconds === sec);
          return (
            <button
              key={sec}
              type="button"
              onClick={() => startRestTimer(sec, timer.exerciseName)}
              className={`min-h-[44px] rounded-full font-mono-tabular text-xs font-semibold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635] active:scale-[0.98] ${
                isCurrentPreset
                  ? 'bg-[#222a3d] text-[#dae2fd] border border-[#A3E635]/60'
                  : 'bg-[#131b2e] text-[#94A3B8] border border-white/[0.06] hover:text-[#dae2fd] hover:bg-[#222a3d]'
              }`}
            >
              {sec}s
            </button>
          );
        })}
      </div>

      {/* Primary timer controls */}
      <div className="mt-3 grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => adjustTimer(-15)}
          className="min-h-[48px] rounded-xl border border-[#334155] bg-[#131b2e] font-mono-tabular text-xs font-semibold text-[#dae2fd] hover:bg-[#222a3d] active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635]"
        >
          -15s
        </button>

        <button
          type="button"
          onClick={
            timer.active
              ? pauseResumeTimer
              : () => startRestTimer(profile.defaultRestSeconds, timer.exerciseName)
          }
          className="col-span-2 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full bg-[#A3E635] px-4 text-sm font-bold text-[#0F172A] hover:opacity-95 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ccff80]"
        >
          {isRunning ? (
            <>
              <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Pausar</span>
            </>
          ) : (
            <>
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>{timer.paused ? 'Retomar' : 'Iniciar'}</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => adjustTimer(15)}
          className="min-h-[48px] rounded-xl border border-[#334155] bg-[#131b2e] font-mono-tabular text-xs font-semibold text-[#dae2fd] hover:bg-[#222a3d] active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635]"
        >
          +15s
        </button>
      </div>

      {(timer.active || timer.justFinished) && (
        <button
          type="button"
          onClick={skipTimer}
          className="mt-2 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl text-xs font-semibold text-[#94A3B8] hover:bg-[#222a3d] hover:text-[#dae2fd] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isFinished ? 'Zerar aviso' : 'Pular descanso'}</span>
        </button>
      )}
    </section>
  );
}
