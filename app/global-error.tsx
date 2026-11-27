'use client';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="pt-BR" className="dark">
      <body className="min-h-screen bg-[#0b1326] text-[#dae2fd] flex items-center justify-center px-4">
        <div className="max-w-md w-full rounded-2xl bg-[#171f33] border border-white/[0.08] p-6 text-center space-y-4">
          <p className="font-display text-2xl font-extrabold text-[#A3E635]">Vigor</p>
          <h1 className="text-lg font-bold text-[#dae2fd]">
            Algo inesperado aconteceu
          </h1>
          <p className="text-sm text-[#94A3B8]">
            Ocorreu um erro temporário ao carregar a aplicação. Tente recarregar a página.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="min-h-[44px] rounded-full bg-[#A3E635] px-6 text-sm font-bold text-[#0F172A]"
          >
            Tentar novamente
          </button>
        </div>
      </body>
    </html>
  );
}
