import type { Metadata } from 'next';
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { AppShell } from '@/components/AppShell';
import { VigorProvider } from '@/lib/vigor-context';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Vigor — Rotina de Exercícios Híbrida',
  description:
    'Aplicativo de rotina de exercícios híbrida (Academia e Casa) com registro de séries, cargas, repetições e timer de descanso.',
  openGraph: {
    title: 'Vigor — Rotina de Exercícios Híbrida',
    description:
      'Aplicativo de rotina de exercícios híbrida (Academia e Casa) com registro de séries, cargas, repetições e timer de descanso.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`dark ${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#0b1326] text-[#dae2fd] antialiased">
        <VigorProvider>
          <AppShell>{children}</AppShell>
        </VigorProvider>
      </body>
    </html>
  );
}
