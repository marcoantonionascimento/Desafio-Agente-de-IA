'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Flame,
  Loader2,
  LogOut,
  Save,
  Trash2,
  Trophy,
  User,
  Wand2,
} from 'lucide-react';
import { ProgressRing } from '@/components/ProgressRing';
import type {
  ExperienceLevel,
  HomeEquipment,
  PrimaryTrainingMode,
  TrainingGoal,
  WeightUnit,
} from '@/lib/types';
import {
  EQUIPMENT_LABELS,
  GOAL_LABELS,
  LEVEL_LABELS,
  PRIMARY_MODE_LABELS,
  WEEKDAY_LABELS,
  formatDurationMinutes,
  formatRelativeDatePt,
  formatVolume,
  formatWeight,
} from '@/lib/units';
import { useVigor } from '@/lib/vigor-context';

const GOAL_OPTIONS: TrainingGoal[] = [
  'hipertrofia',
  'emagrecimento',
  'condicionamento',
  'manutencao',
];
const LEVEL_OPTIONS: ExperienceLevel[] = ['iniciante', 'intermediario', 'avancado'];
const MODE_OPTIONS: PrimaryTrainingMode[] = ['casa', 'academia', 'hibrido'];
const EQUIPMENT_OPTIONS: HomeEquipment[] = [
  'peso_corporal',
  'halteres',
  'elasticos',
  'barra_fixa',
];
const DURATION_PRESETS = [20, 30, 45, 60, 75, 90] as const;
const REST_OPTIONS = [45, 60, 90, 120] as const;

export default function PerfilPage() {
  const {
    authUser,
    profile,
    sessions,
    personalRecords,
    weeklyCompletedDays,
    streakCount,
    longestStreak,
    aiBusy,
    aiError,
    clearAiError,
    updateUserProfile,
    deleteProfileAndData,
    generateAiRoutine,
    signOutUser,
  } = useVigor();

  const [name, setName] = useState(profile.name);
  const [goal, setGoal] = useState<TrainingGoal>(profile.goal);
  const [level, setLevel] = useState<ExperienceLevel>(profile.level);
  const [primaryMode, setPrimaryMode] = useState<PrimaryTrainingMode>(profile.primaryMode);
  const [homeEquipment, setHomeEquipment] = useState<HomeEquipment[]>(profile.homeEquipment);
  const [maxSessionMinutes, setMaxSessionMinutes] = useState(profile.maxSessionMinutes);
  const [trainingDays, setTrainingDays] = useState<number[]>(profile.trainingDays);
  const [unit, setUnit] = useState<WeightUnit>(profile.unit);
  const [defaultRestSeconds, setDefaultRestSeconds] = useState<45 | 60 | 90 | 120>(
    profile.defaultRestSeconds
  );
  const [soundEnabled, setSoundEnabled] = useState(profile.soundEnabled);

  const [imgError, setImgError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Sync local form state when profile loads from Firestore
  useEffect(() => {
    setName(profile.name);
    setGoal(profile.goal);
    setLevel(profile.level);
    setPrimaryMode(profile.primaryMode);
    setHomeEquipment(profile.homeEquipment);
    setMaxSessionMinutes(profile.maxSessionMinutes);
    setTrainingDays(profile.trainingDays);
    setUnit(profile.unit);
    setDefaultRestSeconds(profile.defaultRestSeconds);
    setSoundEnabled(profile.soundEnabled);
  }, [profile]);

  const totalVolumeAllTimeKg = useMemo(
    () => sessions.reduce((acc, s) => acc + s.totalVolumeKg, 0),
    [sessions]
  );

  const weeklyGoalTarget = Math.max(1, trainingDays.length);
  const weeklyProgressPercent = Math.min(
    100,
    Math.round((weeklyCompletedDays / weeklyGoalTarget) * 100)
  );

  const toggleEquipment = (item: HomeEquipment) => {
    setHomeEquipment((prev) => {
      if (prev.includes(item)) {
        const next = prev.filter((x) => x !== item);
        return next.length > 0 ? next : ['peso_corporal'];
      }
      return [...prev, item];
    });
  };

  const toggleTrainingDay = (dayIdx: number) => {
    setTrainingDays((prev) => {
      if (prev.includes(dayIdx)) {
        if (prev.length <= 1) return prev;
        return prev.filter((d) => d !== dayIdx);
      }
      return [...prev, dayIdx].sort((a, b) => a - b);
    });
  };

  const buildProfilePayload = () => ({
    name: name.trim() || 'Atleta Vigor',
    goal,
    level,
    primaryMode,
    homeEquipment: homeEquipment.length > 0 ? homeEquipment : (['peso_corporal'] as HomeEquipment[]),
    maxSessionMinutes: Math.max(15, Math.min(180, Math.round(maxSessionMinutes))),
    trainingDays: trainingDays.length > 0 ? trainingDays : [0, 2, 4],
    unit,
    defaultRestSeconds,
    soundEnabled,
  });

  const handleSaveOnly = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError('Informe seu nome para salvar o perfil.');
      return;
    }
    setSaving(true);
    try {
      await updateUserProfile(buildProfilePayload());
      setSavedNotice('Perfil salvo com sucesso.');
      window.setTimeout(() => setSavedNotice(null), 2500);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar perfil.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndGenerate = async () => {
    setFormError(null);
    clearAiError();
    if (!name.trim()) {
      setFormError('Informe seu nome antes de gerar sua rotina.');
      return;
    }
    setSaving(true);
    try {
      const payload = buildProfilePayload();
      await updateUserProfile(payload);
      const ok = await generateAiRoutine({ ...profile, ...payload });
      if (ok) {
        setSavedNotice('Perfil salvo e nova rotina semanal gerada pela IA!');
        window.setTimeout(() => setSavedNotice(null), 3500);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar e gerar rotina.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-5 sm:pt-8 space-y-6">
      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-semibold text-[#94A3B8] hover:text-[#dae2fd] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Voltar ao Dashboard</span>
        </Link>

        <button
          type="button"
          onClick={() => void signOutUser()}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-full border border-[#334155] bg-[#171f33] px-4 text-xs font-semibold text-[#dae2fd] hover:bg-[#222a3d] transition-colors"
        >
          <LogOut className="h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
          <span>Sair da conta</span>
        </button>
      </div>

      {/* Athlete Identity Hero */}
      <section className="rounded-2xl bg-[#171f33] border border-white/[0.08] p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="flex items-center gap-4 sm:gap-5">
            {!imgError ? (
              <img
                src={profile.avatarUrl}
                alt={`Foto de perfil de ${profile.name}`}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="h-20 w-20 sm:h-24 sm:w-24 rounded-2xl object-cover border border-white/[0.12] shrink-0"
              />
            ) : (
              <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-2xl bg-[#222a3d] border border-white/[0.12] flex items-center justify-center shrink-0">
                <User className="h-9 w-9 text-[#A3E635]" aria-hidden="true" />
              </div>
            )}

            <div className="min-w-0">
              <p className="text-xs font-medium text-[#94A3B8] truncate">
                {GOAL_LABELS[profile.goal]} · {LEVEL_LABELS[profile.level]} ·{' '}
                {PRIMARY_MODE_LABELS[profile.primaryMode]}
              </p>
              <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-[#dae2fd] truncate">
                {profile.name}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-[#94A3B8] truncate">
                {authUser?.email || 'Conta conectada'} · {profile.maxSessionMinutes} min/sessão
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 md:pt-0 border-t md:border-t-0 border-white/[0.08]">
            <div className="flex items-center gap-3">
              <ProgressRing
                value={weeklyProgressPercent}
                size={60}
                strokeWidth={5}
                label={`${weeklyCompletedDays}/${weeklyGoalTarget}`}
              />
              <div>
                <p className="text-xs text-[#94A3B8]">Meta sem.</p>
                <p className="font-mono-tabular text-sm font-bold text-[#dae2fd]">
                  {weeklyProgressPercent}%
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs text-[#94A3B8]">Sequência</p>
              <div className="mt-1 flex items-center gap-1.5">
                <Flame className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
                <span className="font-mono-tabular text-lg font-bold text-[#dae2fd]">
                  {streakCount} dias
                </span>
              </div>
              {longestStreak > 0 && (
                <p className="text-[11px] text-[#94A3B8] font-mono-tabular">
                  Recorde: {longestStreak} dias
                </p>
              )}
            </div>

            <div>
              <p className="text-xs text-[#94A3B8]">Treinos</p>
              <p className="mt-1 font-mono-tabular text-lg font-bold text-[#dae2fd]">
                {sessions.length}
              </p>
            </div>

            <div>
              <p className="text-xs text-[#94A3B8]">Volume total</p>
              <p className="mt-1 font-mono-tabular text-lg font-bold text-[#A3E635]">
                {formatVolume(totalVolumeAllTimeKg, profile.unit)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Full User Profile CRUD + AI Generator */}
        <form
          onSubmit={handleSaveOnly}
          className="lg:col-span-7 rounded-2xl bg-[#171f33] border border-white/[0.08] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[#dae2fd]">
                Configuração do Perfil Híbrido
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm text-[#94A3B8]">
                Personalize seus objetivos, equipamentos e gere uma nova rotina semanal com IA.
              </p>
            </div>
          </div>

          {savedNotice && (
            <div
              role="status"
              className="rounded-xl border border-[#A3E635]/50 bg-[#A3E635]/10 px-4 py-3 flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#A3E635]"
            >
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{savedNotice}</span>
            </div>
          )}

          {(formError || aiError) && (
            <div
              role="alert"
              className="rounded-xl border border-[#ffb4ab]/40 bg-[#93000a]/25 px-4 py-3 flex items-start gap-2 text-xs sm:text-sm text-[#ffdad6]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{formError || aiError}</span>
            </div>
          )}

          {/* Athlete Name */}
          <div>
            <label
              htmlFor="profile-name"
              className="block text-xs font-semibold text-[#c2cab0] mb-1.5"
            >
              Nome do atleta
            </label>
            <input
              id="profile-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[48px] rounded-lg border border-[#334155] bg-[#0b1326] px-3.5 text-sm text-[#dae2fd] focus:border-[#A3E635] focus:outline-none"
            />
          </div>

          {/* Goal & Level */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="profile-goal"
                className="block text-xs font-semibold text-[#c2cab0] mb-1.5"
              >
                Objetivo principal
              </label>
              <select
                id="profile-goal"
                value={goal}
                onChange={(e) => setGoal(e.target.value as TrainingGoal)}
                className="w-full min-h-[48px] rounded-lg border border-[#334155] bg-[#0b1326] px-3 text-sm text-[#dae2fd] focus:border-[#A3E635] focus:outline-none"
              >
                {GOAL_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {GOAL_LABELS[opt]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="profile-level"
                className="block text-xs font-semibold text-[#c2cab0] mb-1.5"
              >
                Nível de experiência
              </label>
              <select
                id="profile-level"
                value={level}
                onChange={(e) => setLevel(e.target.value as ExperienceLevel)}
                className="w-full min-h-[48px] rounded-lg border border-[#334155] bg-[#0b1326] px-3 text-sm text-[#dae2fd] focus:border-[#A3E635] focus:outline-none"
              >
                {LEVEL_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {LEVEL_LABELS[opt]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Primary Mode (Casa / Academia / Híbrido) */}
          <div>
            <span className="block text-xs font-semibold text-[#c2cab0] mb-2">
              Modo principal de treino
            </span>
            <div
              role="group"
              aria-label="Modo principal"
              className="grid grid-cols-3 rounded-full bg-[#0b1326] border border-white/[0.08] p-1"
            >
              {MODE_OPTIONS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPrimaryMode(m)}
                  aria-pressed={primaryMode === m}
                  className={`min-h-[44px] rounded-full text-xs sm:text-sm font-bold transition-colors ${
                    primaryMode === m
                      ? 'bg-[#A3E635] text-[#0F172A]'
                      : 'text-[#94A3B8] hover:text-[#dae2fd]'
                  }`}
                >
                  {PRIMARY_MODE_LABELS[m]}
                </button>
              ))}
            </div>
          </div>

          {/* Home Equipment Checklist */}
          <div>
            <span className="block text-xs font-semibold text-[#c2cab0] mb-2">
              Equipamentos disponíveis em casa
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {EQUIPMENT_OPTIONS.map((eq) => {
                const selected = homeEquipment.includes(eq);
                return (
                  <button
                    key={eq}
                    type="button"
                    onClick={() => toggleEquipment(eq)}
                    aria-pressed={selected}
                    className={`min-h-[48px] flex items-center justify-between rounded-xl px-3.5 text-xs sm:text-sm font-semibold transition-colors ${
                      selected
                        ? 'bg-[#A3E635]/15 border-[1.5px] border-[#A3E635] text-[#dae2fd]'
                        : 'bg-[#0b1326] border border-white/[0.08] text-[#94A3B8] hover:text-[#dae2fd]'
                    }`}
                  >
                    <span>{EQUIPMENT_LABELS[eq]}</span>
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded ${
                        selected ? 'bg-[#A3E635] text-[#0F172A]' : 'border border-[#475569]'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Max Session Minutes */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label
                htmlFor="profile-max-minutes"
                className="text-xs font-semibold text-[#c2cab0]"
              >
                Tempo máximo por sessão (minutos)
              </label>
              <span className="font-mono-tabular text-xs font-bold text-[#A3E635]">
                {maxSessionMinutes} min
              </span>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-2.5">
              {DURATION_PRESETS.map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => setMaxSessionMinutes(min)}
                  className={`min-h-[44px] rounded-full font-mono-tabular text-xs font-bold transition-colors ${
                    maxSessionMinutes === min
                      ? 'bg-[#A3E635] text-[#0F172A]'
                      : 'bg-[#0b1326] text-[#94A3B8] border border-white/[0.08] hover:text-[#dae2fd]'
                  }`}
                >
                  {min}m
                </button>
              ))}
            </div>

            <input
              id="profile-max-minutes"
              type="number"
              inputMode="numeric"
              min={15}
              max={180}
              value={maxSessionMinutes}
              onChange={(e) =>
                setMaxSessionMinutes(Math.max(15, Math.min(180, Number(e.target.value) || 15)))
              }
              className="w-full min-h-[48px] rounded-lg border border-[#334155] bg-[#0b1326] px-3.5 font-mono-tabular text-sm text-[#dae2fd] focus:border-[#A3E635] focus:outline-none"
            />
          </div>

          {/* Training Days of the Week */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#c2cab0]">
                Dias da semana de treino
              </span>
              <span className="font-mono-tabular text-xs text-[#94A3B8]">
                {trainingDays.length} dias/sem
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAY_LABELS.map((d) => {
                const active = trainingDays.includes(d.index);
                return (
                  <button
                    key={d.index}
                    type="button"
                    onClick={() => toggleTrainingDay(d.index)}
                    aria-pressed={active}
                    aria-label={d.full}
                    className={`min-h-[48px] rounded-xl font-display text-xs font-bold transition-colors ${
                      active
                        ? 'bg-[#A3E635] text-[#0F172A]'
                        : 'bg-[#0b1326] text-[#94A3B8] border border-white/[0.08] hover:text-[#dae2fd]'
                    }`}
                  >
                    {d.short}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Unit & Default Rest */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-semibold text-[#c2cab0] mb-2">
                Unidade de carga
              </span>
              <div
                role="group"
                aria-label="Unidade de peso"
                className="grid grid-cols-2 rounded-full bg-[#0b1326] border border-white/[0.08] p-1"
              >
                <button
                  type="button"
                  onClick={() => setUnit('kg')}
                  aria-pressed={unit === 'kg'}
                  className={`min-h-[44px] rounded-full text-sm font-bold transition-colors ${
                    unit === 'kg'
                      ? 'bg-[#A3E635] text-[#0F172A]'
                      : 'text-[#94A3B8] hover:text-[#dae2fd]'
                  }`}
                >
                  kg
                </button>
                <button
                  type="button"
                  onClick={() => setUnit('lbs')}
                  aria-pressed={unit === 'lbs'}
                  className={`min-h-[44px] rounded-full text-sm font-bold transition-colors ${
                    unit === 'lbs'
                      ? 'bg-[#A3E635] text-[#0F172A]'
                      : 'text-[#94A3B8] hover:text-[#dae2fd]'
                  }`}
                >
                  lbs
                </button>
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#c2cab0] mb-2">
                Descanso padrão
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {REST_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setDefaultRestSeconds(sec)}
                    aria-pressed={defaultRestSeconds === sec}
                    className={`min-h-[48px] rounded-full font-mono-tabular text-xs font-bold transition-colors ${
                      defaultRestSeconds === sec
                        ? 'bg-[#A3E635] text-[#0F172A]'
                        : 'bg-[#0b1326] text-[#94A3B8] border border-white/[0.08] hover:text-[#dae2fd]'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Sound Toggle */}
          <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
            <div>
              <p className="text-sm font-semibold text-[#dae2fd]">Alerta sonoro do timer</p>
              <p className="text-xs text-[#94A3B8]">
                Tocar aviso suave ao encerrar o descanso
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={soundEnabled}
              onClick={() => setSoundEnabled((prev) => !prev)}
              className={`min-h-[44px] min-w-[68px] rounded-full px-3 text-xs font-bold transition-colors ${
                soundEnabled
                  ? 'bg-[#A3E635] text-[#0F172A]'
                  : 'bg-[#0b1326] text-[#94A3B8] border border-white/[0.08]'
              }`}
            >
              {soundEnabled ? 'Ativo' : 'Mudo'}
            </button>
          </div>

          {/* Submit Buttons */}
          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <button
              type="submit"
              disabled={saving || aiBusy}
              className="min-h-[52px] inline-flex items-center justify-center gap-2 rounded-full border border-[#334155] bg-[#131b2e] px-5 text-sm font-bold text-[#dae2fd] hover:bg-[#222a3d] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <Save className="h-4 w-4 text-[#A3E635]" aria-hidden="true" />
              <span>{saving ? 'Salvando...' : 'Salvar Perfil'}</span>
            </button>

            <button
              type="button"
              disabled={saving || aiBusy}
              onClick={() => void handleSaveAndGenerate()}
              className="flex-1 min-h-[52px] inline-flex items-center justify-center gap-2 rounded-full bg-[#A3E635] px-6 text-sm font-bold text-[#0F172A] hover:opacity-95 active:scale-[0.98] disabled:opacity-60 transition-all whitespace-nowrap"
            >
              {aiBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Gerando rotina semanal com IA...</span>
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" aria-hidden="true" />
                  <span>Salvar e Gerar Rotina com IA</span>
                </>
              )}
            </button>
          </div>

          {/* Profile CRUD Delete */}
          <div className="pt-4 border-t border-white/[0.08]">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[48px] inline-flex items-center gap-2 rounded-full border border-[#334155] px-4 text-xs font-semibold text-[#94A3B8] hover:text-[#ffb4ab] hover:border-[#ffb4ab]/40 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Excluir perfil e dados salvos</span>
              </button>
            ) : (
              <div className="rounded-xl bg-[#131b2e] border border-[#ffb4ab]/30 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#dae2fd]">
                  Essa ação apaga seu perfil, rotina e histórico salvos e encerra sua sessão.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[44px] rounded-full border border-[#334155] px-4 text-xs font-semibold text-[#dae2fd]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteProfileAndData()}
                    className="min-h-[44px] rounded-full bg-[#ffb4ab] px-4 text-xs font-bold text-[#690005]"
                  >
                    Confirmar Exclusão
                  </button>
                </div>
              </div>
            )}
          </div>
        </form>

        {/* Right: Personal Records & Recent Session History */}
        <div className="lg:col-span-5 space-y-6">
          {/* Personal Records */}
          <section className="rounded-2xl bg-[#171f33] border border-white/[0.08] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-[#F59E0B]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#dae2fd]">
                  Recordes Pessoais
                </h2>
              </div>
              <span className="text-xs text-[#94A3B8]">Séries concluídas</span>
            </div>

            {personalRecords.length === 0 ? (
              <div className="rounded-xl bg-[#131b2e] p-5 text-center">
                <p className="text-sm font-medium text-[#dae2fd]">
                  Nenhum recorde com carga registrado ainda
                </p>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Conclua séries com carga no Dashboard para acompanhar sua evolução.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {personalRecords.map((pr) => (
                  <li
                    key={pr.exerciseName}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#dae2fd] truncate">
                        {pr.exerciseName}
                      </p>
                      <p className="text-xs text-[#94A3B8]">{pr.muscleGroup}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono-tabular text-sm font-bold text-[#F59E0B]">
                        {formatWeight(pr.bestWeightKg, profile.unit)}
                      </p>
                      <p className="font-mono-tabular text-xs text-[#94A3B8]">
                        {pr.bestReps} reps
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Workout Session History */}
          <section className="rounded-2xl bg-[#171f33] border border-white/[0.08] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="font-display text-lg font-bold text-[#dae2fd]">
                Histórico Recente
              </h2>
              <span className="font-mono-tabular text-xs font-semibold text-[#94A3B8]">
                {sessions.length} sessões
              </span>
            </div>

            {sessions.length === 0 ? (
              <div className="rounded-xl bg-[#131b2e] p-5 text-center">
                <p className="text-sm font-medium text-[#dae2fd]">Nenhum treino registrado</p>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Finalize um treino no Dashboard para começar seu histórico semanal.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {sessions.slice(0, 8).map((session) => (
                  <li
                    key={session.id}
                    className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-[#94A3B8]">
                        {formatRelativeDatePt(session.dateIso)} · {session.dayName} ·{' '}
                        {session.mode === 'academia' ? 'Academia' : 'Casa'}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-[#dae2fd] truncate">
                        {session.focusTitle}
                      </p>
                      {session.feedbackDiario && (
                        <p className="mt-0.5 text-xs text-[#94A3B8] truncate">
                          “{session.feedbackDiario}”
                        </p>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-mono-tabular text-sm font-bold text-[#A3E635]">
                        {formatVolume(session.totalVolumeKg, profile.unit)}
                      </p>
                      <p className="font-mono-tabular text-xs text-[#94A3B8]">
                        {session.completedSets}/{session.totalSets} séries ·{' '}
                        {formatDurationMinutes(session.durationSeconds)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
