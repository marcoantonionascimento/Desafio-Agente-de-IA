import { NextRequest, NextResponse } from 'next/server';
import { verifyBearerAuth } from '@/src/lib/firebase-admin';
import { getOrCreateUserBootstrap } from '@/src/db/repositories';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  let decoded;
  try {
    decoded = await verifyBearerAuth(req);
  } catch {
    return NextResponse.json({ error: 'Sessão inválida ou expirada.' }, { status: 401 });
  }

  try {
    const fallbackName =
      typeof decoded.name === 'string' && decoded.name.trim()
        ? decoded.name
        : typeof decoded.email === 'string'
        ? decoded.email.split('@')[0]
        : null;

    const data = await getOrCreateUserBootstrap(decoded.uid, fallbackName);
    return NextResponse.json(data);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Erro ao carregar dados do usuário.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
