import {
  GoogleGenAI,
  ThinkingLevel,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';
import type { NextRequest } from 'next/server';
import { verifyBearerAuth } from '@/src/lib/firebase-admin';

export const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
export const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY não configurada no servidor.');
  }
  if (
    /[^\x21-\x7E]/.test(apiKey) ||
    apiKey.includes('...') ||
    apiKey.toLowerCase().includes('default gemini')
  ) {
    throw new Error(
      'GEMINI_API_KEY_MASKED: O valor configurado parece ser o rótulo mascarado. Cole a chave completa (começando com AIza...) obtida no botão Copiar.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function verifyFirebaseBearerToken(req: NextRequest): Promise<string> {
  const decoded = await verifyBearerAuth(req);
  return decoded.uid;
}

function getErrorStatusCode(error: unknown): number | null {
  if (typeof error === 'object' && error !== null) {
    if ('status' in error && typeof (error as { status?: unknown }).status === 'number') {
      return (error as { status: number }).status;
    }
    if ('code' in error && typeof (error as { code?: unknown }).code === 'number') {
      return (error as { code: number }).code;
    }
  }
  if (error instanceof Error) {
    if (error.message.includes('503') || error.message.includes('UNAVAILABLE')) return 503;
    if (error.message.includes('429') || error.message.includes('RESOURCE_EXHAUSTED')) return 429;
    if (error.message.includes('404') || error.message.includes('NOT_FOUND')) return 404;
    if (error.message.includes('403') || error.message.includes('PERMISSION_DENIED')) return 403;
  }
  return null;
}

function isTransientGeminiError(error: unknown): boolean {
  const status = getErrorStatusCode(error);
  if (status === 503 || status === 502 || status === 500 || status === 429) {
    return true;
  }
  if (error instanceof Error) {
    if (error.name === 'AbortError' || error.name === 'TimeoutError') {
      return true;
    }
    const msg = error.message.toUpperCase();
    return (
      msg.includes('UNAVAILABLE') ||
      msg.includes('HIGH DEMAND') ||
      msg.includes('OVERLOADED') ||
      msg.includes('TIMEOUT') ||
      msg.includes('ABORTED') ||
      msg.includes('ECONNRESET') ||
      msg.includes('FETCH FAILED')
    );
  }
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParameters, 'model'> & { model?: string }
): Promise<GenerateContentResponse> {
  const primaryModel = params.model ?? PRIMARY_GEMINI_MODEL;
  const startedAt = Date.now();
  const maxTotalBudgetMs = 48000;
  const attempts: Array<{ model: string; delayBeforeMs: number; timeoutMs: number }> = [
    { model: primaryModel, delayBeforeMs: 0, timeoutMs: 16000 },
    {
      model: primaryModel,
      delayBeforeMs: 500 + Math.floor(Math.random() * 250),
      timeoutMs: 14000,
    },
    {
      model: FALLBACK_GEMINI_MODEL,
      delayBeforeMs: 200 + Math.floor(Math.random() * 150),
      timeoutMs: 12000,
    },
    {
      model: FALLBACK_GEMINI_MODEL,
      delayBeforeMs: 600 + Math.floor(Math.random() * 250),
      timeoutMs: 10000,
    },
  ];

  let lastError: unknown;
  for (const step of attempts) {
    const remainingBudget = maxTotalBudgetMs - (Date.now() - startedAt);
    if (remainingBudget <= 3000) {
      break;
    }
    if (step.delayBeforeMs > 0) {
      await sleep(Math.min(step.delayBeforeMs, remainingBudget - 3000));
    }
    const effectiveTimeoutMs = Math.min(
      step.timeoutMs,
      Math.max(3000, maxTotalBudgetMs - (Date.now() - startedAt))
    );

    const baseConfig = params.config ?? {};
    const stepConfig =
      step.model === PRIMARY_GEMINI_MODEL
        ? {
            ...baseConfig,
            thinkingConfig: baseConfig.thinkingConfig ?? {
              thinkingLevel: ThinkingLevel.LOW,
            },
            abortSignal: AbortSignal.timeout(effectiveTimeoutMs),
          }
        : {
            ...baseConfig,
            abortSignal: AbortSignal.timeout(effectiveTimeoutMs),
          };

    try {
      return await ai.models.generateContent({
        ...params,
        model: step.model,
        config: stepConfig,
      });
    } catch (error) {
      lastError = error;
      const errStatus = getErrorStatusCode(error);
      console.warn(
        `Gemini call failed for ${step.model}:`,
        error instanceof Error ? error.message.slice(0, 180) : error
      );
      const canFallbackOnNotFound = step.model === primaryModel && errStatus === 404;
      if (!isTransientGeminiError(error) && !canFallbackOnNotFound) {
        throw error;
      }
    }
  }

  throw lastError;
}

export function formatGeminiHttpError(error: unknown): {
  status: number;
  message: string;
} {
  const status = getErrorStatusCode(error);
  const raw = error instanceof Error ? error.message : '';
  const upper = raw.toUpperCase();

  console.error('Gemini route error:', { status, message: raw.slice(0, 300) });

  if (upper.includes('GEMINI_API_KEY_MASKED')) {
    return {
      status: 400,
      message:
        'A variável GEMINI_API_KEY está com o texto mascarado ("Default Gemini API Key • ..."). Use o botão Copiar no AI Studio para colar a chave completa (AIza...).',
    };
  }
  if (upper.includes('GEMINI_API_KEY')) {
    return {
      status: 500,
      message:
        'Chave GEMINI_API_KEY não configurada nas variáveis de ambiente do servidor.',
    };
  }
  if (status === 503 || upper.includes('UNAVAILABLE') || upper.includes('HIGH DEMAND')) {
    return {
      status: 503,
      message:
        'A IA está passando por um pico temporário de demanda (503). Aguarde alguns segundos e tente novamente.',
    };
  }
  if (status === 429 || upper.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Limite de requisições da IA atingido no momento. Aguarde um instante antes de tentar novamente.',
    };
  }
  if (
    status === 403 ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('API_KEY_INVALID')
  ) {
    return {
      status: 403,
      message:
        'Verifique a chave GEMINI_API_KEY nas configurações de Secrets do projeto.',
    };
  }
  if (status === 404 || upper.includes('NOT_FOUND')) {
    return {
      status: 502,
      message: 'Modelo de IA indisponível no momento. Tente novamente em instantes.',
    };
  }

  return {
    status: 500,
    message: 'Não foi possível concluir a geração com a IA agora. Tente novamente em instantes.',
  };
}
