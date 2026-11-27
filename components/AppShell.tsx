'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Dumbbell, Timer, User, X } from 'lucide-react';
import { formatClock } from '@/lib/units';
import { useVigor } from '@/lib/vigor-context';
import { AuthScreen } from './AuthScreen';
import { RestTimerPanel } from './RestTimerPanel';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { authUser, authLoading, timer, profile, startRestTimer } = useVigor();
  const [timerSheetOpen, setTimerSheetOpen] = useState(false);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0b1326] text-[#dae2fd] flex items-center justify-center px-4">
        <div className="text-center space-y-2">
          <p className="font-display text-2xl font-extrabold text-[#A3E635]">Vigor</p>
          <p className="text-sm text-[#94A3B8]">Carregando sua rotina híbrida...</p>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return <AuthScreen />;
  }

  const isDashboard = pathname === '/';
  const isProfile = pathname === '/perfil';

  const handlePrimaryTimerClick = () => {
    if (!timer.active && !timer.justFinished) {
      startRestTimer(profile.defaultRestSeconds, null);
    }
    setTimerSheetOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#0b1326] text-[#dae2fd] flex flex-col">
      {/* Desktop Top Bar: Strict 3-Zone Contract */}
      <header className="hidden md:block sticky top-0 z-40 border-b border-white/[0.08] bg-[#0b1326]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-8 px-6">
          {/* Zone 1: Single-line brand wordmark */}
          <Link
            href="/"
            className="font-display text-xl font-extrabold tracking-tight text-[#dae2fd] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635] rounded"
          >
            Vigor
          </Link>

          {/* Zone 2: Clean text navigation links */}
          <nav aria-label="Navegação principal" className="flex items-center gap-8">
            <Link
              href="/"
              className={`py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                isDashboard
                  ? 'border-[#A3E635] text-[#dae2fd]'
                  : 'border-transparent text-[#94A3B8] hover:text-[#dae2fd]'
              }`}
            >
              Dashboard
            </Link>
            <Link
              href="/perfil"
              className={`py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                isProfile
                  ? 'border-[#A3E635] text-[#dae2fd]'
                  : 'border-transparent text-[#94A3B8] hover:text-[#dae2fd]'
              }`}
            >
              Perfil
            </Link>
          </nav>

          {/* Zone 3: Single primary action button */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handlePrimaryTimerClick}
              className={`min-h-[44px] inline-flex items-center gap-2 rounded-full px-5 text-sm font-bold transition-all active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635] ${
                timer.active && !timer.paused
                  ? 'bg-[#F59E0B] text-[#0F172A]'
                  : 'bg-[#A3E635] text-[#0F172A] hover:opacity-95'
              }`}
            >
              <Timer className="h-4 w-4" aria-hidden="true" />
              <span className={timer.active ? 'font-mono-tabular' : ''}>
                {timer.active
                  ? `Descanso ${formatClock(timer.remainingSeconds)}`
                  : timer.justFinished
                  ? 'Descanso Pronto'
                  : 'Timer Rápido'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Header (48px) */}
      <header className="md:hidden sticky top-0 z-40 h-12 border-b border-white/[0.08] bg-[#0b1326]/95 backdrop-blur-md">
        <div className="flex h-full items-center justify-between px-4">
          <Link
            href="/"
            className="font-display text-lg font-extrabold tracking-tight text-[#dae2fd] whitespace-nowrap shrink-0"
          >
            Vigor
          </Link>

          <button
            type="button"
            onClick={handlePrimaryTimerClick}
            aria-label="Abrir timer de descanso"
            className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-full px-3.5 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
              timer.active && !timer.paused
                ? 'bg-[#F59E0B] text-[#0F172A]'
                : timer.justFinished
                ? 'bg-[#A3E635] text-[#0F172A]'
                : 'bg-[#171f33] text-[#dae2fd] border border-white/[0.08]'
            }`}
          >
            <Timer className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-mono-tabular">
              {timer.active
                ? formatClock(timer.remainingSeconds)
                : timer.justFinished
                ? 'Pronto!'
                : 'Descanso'}
            </span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 pb-24 md:pb-12">{children}</main>

      {/* Mobile Fixed Bottom Tab Bar (64px) */}
      <nav
        aria-label="Navegação inferior"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-white/[0.08] bg-[#0b1326]/95 backdrop-blur-md"
      >
        <div className="grid h-full grid-cols-2">
          <Link
            href="/"
            className={`flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors ${
              isDashboard ? 'text-[#A3E635]' : 'text-[#94A3B8] hover:text-[#dae2fd]'
            }`}
          >
            <Dumbbell className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px] font-semibold leading-none">Dashboard</span>
          </Link>

          <Link
            href="/perfil"
            className={`flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors ${
              isProfile ? 'text-[#A3E635]' : 'text-[#94A3B8] hover:text-[#dae2fd]'
            }`}
          >
            <User className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px] font-semibold leading-none">Perfil</span>
          </Link>
        </div>
      </nav>

      {/* Quick Timer Modal / Bottom Sheet */}
      {timerSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Controle do timer de descanso"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#222a3d] border border-white/[0.12] p-5">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#475569] sm:hidden" />
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#94A3B8]">
                Controle rápido de intervalo
              </span>
              <button
                type="button"
                onClick={() => setTimerSheetOpen(false)}
                aria-label="Fechar timer"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-[#171f33] text-[#dae2fd] hover:bg-[#2d3449]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <RestTimerPanel />
          </div>
        </div>
      )}
    </div>
  );
}
