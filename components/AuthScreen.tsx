'use client';

import { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { useVigor } from '@/lib/vigor-context';

function translateFirebaseAuthError(err: unknown): { message: string; needsProviderHint?: boolean } {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return { message: 'E-mail ou senha incorretos. Verifique seus dados e tente novamente.' };
    case 'auth/email-already-in-use':
      return { message: 'Este e-mail já está cadastrado. Use a aba Entrar para acessar sua conta.' };
    case 'auth/weak-password':
      return { message: 'A senha precisa ter pelo menos 6 caracteres.' };
    case 'auth/invalid-email':
      return { message: 'Informe um endereço de e-mail válido.' };
    case 'auth/too-many-requests':
      return { message: 'Muitas tentativas seguidas. Aguarde alguns instantes antes de tentar novamente.' };
    case 'auth/operation-not-allowed':
      return {
        message:
          'O provedor de E-mail/Senha ainda não foi ativado no Console do Firebase deste projeto. Ative-o em Authentication > Sign-in method ou entre com o Google abaixo.',
        needsProviderHint: true,
      };
    case 'auth/popup-closed-by-user':
      return { message: 'Login com Google cancelado.' };
    default:
      return {
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível autenticar. Tente novamente.',
      };
  }
}

export function AuthScreen() {
  const { signInWithEmail, signUpWithEmail, signInWithGoogle } = useVigor();

  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsProviderHint, setNeedsProviderHint] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNeedsProviderHint(false);

    if (tab === 'register' && !name.trim()) {
      setErrorMsg('Informe seu nome para criar sua conta.');
      return;
    }
    if (!email.trim() || !password) {
      setErrorMsg('Preencha seu e-mail e sua senha.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('A senha deve conter no mínimo 6 caracteres.');
      return;
    }

    setBusy(true);
    try {
      if (tab === 'login') {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(name, email, password);
      }
    } catch (err) {
      const parsed = translateFirebaseAuthError(err);
      setErrorMsg(parsed.message);
      setNeedsProviderHint(Boolean(parsed.needsProviderHint));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg(null);
    setNeedsProviderHint(false);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const parsed = translateFirebaseAuthError(err);
      setErrorMsg(parsed.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b1326] text-[#dae2fd] flex flex-col justify-center px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <p className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#A3E635]">
            Vigor
          </p>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#dae2fd] text-balance">
            Sua rotina híbrida de Casa e Academia
          </h1>
          <p className="text-sm text-[#94A3B8]">
            Treinos personalizados com IA, registro de séries e replanejamento inteligente sem perder sua sequência.
          </p>
        </div>

        {/* Auth Card */}
        <section className="rounded-2xl bg-[#171f33] border border-white/[0.08] p-5 sm:p-6 space-y-5">
          {/* Tabs: Entrar / Criar Conta */}
          <div
            role="tablist"
            aria-label="Modo de autenticação"
            className="grid grid-cols-2 rounded-full bg-[#0b1326] border border-white/[0.08] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'login'}
              onClick={() => {
                setTab('login');
                setErrorMsg(null);
              }}
              className={`min-h-[44px] rounded-full text-sm font-bold transition-colors ${
                tab === 'login'
                  ? 'bg-[#A3E635] text-[#0F172A]'
                  : 'text-[#94A3B8] hover:text-[#dae2fd]'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'register'}
              onClick={() => {
                setTab('register');
                setErrorMsg(null);
              }}
              className={`min-h-[44px] rounded-full text-sm font-bold transition-colors ${
                tab === 'register'
                  ? 'bg-[#A3E635] text-[#0F172A]'
                  : 'text-[#94A3B8] hover:text-[#dae2fd]'
              }`}
            >
              Criar Conta
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {tab === 'register' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-semibold text-[#c2cab0] mb-1.5"
                >
                  Nome completo
                </label>
                <div className="relative">
                  <User
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex.: Marina Costa"
                    className="w-full min-h-[48px] rounded-lg border border-[#334155] bg-[#0b1326] pl-10 pr-3.5 text-sm text-[#dae2fd] placeholder:text-[#64748b] focus:border-[#A3E635] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-[#c2cab0] mb-1.5"
              >
                E-mail
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@exemplo.com"
                  className="w-full min-h-[48px] rounded-lg border border-[#334155] bg-[#0b1326] pl-10 pr-3.5 text-sm text-[#dae2fd] placeholder:text-[#64748b] focus:border-[#A3E635] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold text-[#c2cab0] mb-1.5"
              >
                Senha
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full min-h-[48px] rounded-lg border border-[#334155] bg-[#0b1326] pl-10 pr-12 text-sm text-[#dae2fd] placeholder:text-[#64748b] focus:border-[#A3E635] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-[#94A3B8] hover:text-[#dae2fd]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-[#ffb4ab]/40 bg-[#93000a]/30 p-3 text-xs leading-relaxed text-[#ffdad6]"
              >
                <p>{errorMsg}</p>
                {needsProviderHint && (
                  <p className="mt-1.5 font-semibold text-[#ffb95f]">
                    Console Firebase → Authentication → Sign-in method → E-mail/senha → Ativar.
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[52px] rounded-full bg-[#A3E635] px-6 text-sm font-bold text-[#0F172A] hover:opacity-95 active:scale-[0.98] disabled:opacity-60 transition-all"
            >
              {busy
                ? 'Processando...'
                : tab === 'login'
                ? 'Entrar no Vigor'
                : 'Criar Conta e Começar'}
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-white/[0.08]" />
            <span className="mx-3 text-xs text-[#94A3B8]">ou</span>
            <div className="flex-grow border-t border-white/[0.08]" />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className="w-full min-h-[48px] rounded-full border border-[#334155] bg-[#131b2e] px-5 text-sm font-semibold text-[#dae2fd] hover:bg-[#222a3d] active:scale-[0.98] disabled:opacity-60 transition-all"
          >
            Continuar com Google
          </button>
        </section>
      </div>
    </div>
  );
}
