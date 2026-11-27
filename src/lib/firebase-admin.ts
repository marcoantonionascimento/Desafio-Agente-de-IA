import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import type { NextRequest } from 'next/server';
import firebaseConfig from '../../firebase-applet-config.json';

function getAdminAuth() {
  if (!getApps().length) {
    const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    if (rawServiceAccount) {
      try {
        const parsed = JSON.parse(rawServiceAccount) as {
          project_id?: string;
          client_email?: string;
          private_key?: string;
        };
        if (parsed.client_email && parsed.private_key) {
          initializeApp({
            credential: cert({
              projectId: parsed.project_id || firebaseConfig.projectId,
              clientEmail: parsed.client_email,
              privateKey: parsed.private_key.replace(/\\n/g, '\n'),
            }),
            projectId: parsed.project_id || firebaseConfig.projectId,
          });
          return getAuth();
        }
      } catch {
        console.warn('Invalid FIREBASE_SERVICE_ACCOUNT_KEY JSON; falling back to projectId.');
      }
    }

    initializeApp({
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || firebaseConfig.projectId,
    });
  }

  return getAuth();
}

export async function verifyBearerAuth(req: NextRequest): Promise<DecodedIdToken> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('UNAUTHORIZED');
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length > 4096) {
    throw new Error('UNAUTHORIZED');
  }

  const auth = getAdminAuth();
  try {
    return await auth.verifyIdToken(token);
  } catch {
    throw new Error('UNAUTHORIZED');
  }
}
