import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import type { NextRequest } from 'next/server';
import firebaseConfig from '../../firebase-applet-config.json';

if (!getApps().length) {
  initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

export const adminAuth = getAuth();

export async function verifyBearerAuth(req: NextRequest): Promise<DecodedIdToken> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('UNAUTHORIZED');
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length > 4096) {
    throw new Error('UNAUTHORIZED');
  }

  try {
    return await adminAuth.verifyIdToken(token);
  } catch {
    throw new Error('UNAUTHORIZED');
  }
}
