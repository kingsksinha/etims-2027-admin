export interface GuardedFetchOptions extends RequestInit {
  timeoutMs?: number;
  skipDedup?: boolean;
}

export interface SessionUsageStats {
  reads: number;
  writes: number;
  patches: number;
  audits: number;
  estimatedCommands: number;
}

const DEDUP_WINDOW_MS = 2000;
const REQUEST_TIMEOUT_MS = 8000;
const CIRCUIT_OPEN_MS = 30_000;
const MAX_RETRIES = 2;
const USAGE_STORAGE_KEY = 'etims_admin_kv_session_usage';

const inflightMap = new Map<string, { promise: Promise<Response>; timestamp: number }>();
let consecutiveFailures = 0;
let circuitOpenUntil = 0;
let circuitListener: ((message: string) => void) | null = null;

function loadStats(): SessionUsageStats {
  try {
    const raw = sessionStorage.getItem(USAGE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.estimatedCommands === 'number') {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return { reads: 0, writes: 0, patches: 0, audits: 0, estimatedCommands: 0 };
}

const sessionStats: SessionUsageStats = loadStats();

function recordCall(url: string, method: string): void {
  const isAudit = url.includes('/api/audit');
  if (isAudit && method === 'POST') {
    sessionStats.audits += 1;
    sessionStats.estimatedCommands += 2; // GET + SET
  } else if (method === 'PATCH' || method === 'DELETE') {
    sessionStats.patches += 1;
    sessionStats.estimatedCommands += 2; // GET + SET
  } else if (method === 'POST') {
    sessionStats.writes += 1;
    sessionStats.estimatedCommands += 2;
  } else {
    sessionStats.reads += 1;
    sessionStats.estimatedCommands += 1;
  }
  try {
    sessionStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(sessionStats));
  } catch {
    // ignore storage errors
  }
}

export function getSessionUsageStats(): SessionUsageStats {
  return { ...sessionStats };
}

export function onServiceUnavailable(listener: ((message: string) => void) | null): void {
  circuitListener = listener;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

async function executeWithRetry(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const delays = [1000, 3000];

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const res = await fetchWithTimeout(url, options, timeoutMs);
      if (res.status === 429 || res.status >= 500) {
        if (attempt < MAX_RETRIES) {
          const retryAfter = res.headers.get('Retry-After');
          const parsedSec = retryAfter ? parseInt(retryAfter, 10) : NaN;
          const waitMs = !Number.isNaN(parsedSec) && parsedSec > 0 ? Math.min(parsedSec * 1000, 10_000) : delays[attempt];
          await sleep(waitMs);
          continue;
        }
        if (res.status >= 500) {
          consecutiveFailures += 1;
          if (consecutiveFailures >= 3) {
            circuitOpenUntil = Date.now() + CIRCUIT_OPEN_MS;
            circuitListener?.('Service temporarily unavailable');
          }
        }
        return res;
      }

      consecutiveFailures = 0;
      return res;
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      if (isAbort && options.signal?.aborted) {
        throw err;
      }
      if (attempt < MAX_RETRIES) {
        await sleep(delays[attempt]);
        continue;
      }
      consecutiveFailures += 1;
      if (consecutiveFailures >= 3) {
        circuitOpenUntil = Date.now() + CIRCUIT_OPEN_MS;
        circuitListener?.('Service temporarily unavailable');
      }
      throw err;
    }
  }

  throw new Error('Service temporarily unavailable');
}

export async function guardedFetch(
  url: string,
  options: GuardedFetchOptions = {}
): Promise<Response> {
  const now = Date.now();
  if (now < circuitOpenUntil) {
    circuitListener?.('Service temporarily unavailable');
    throw new Error('Service temporarily unavailable');
  }

  const { timeoutMs = REQUEST_TIMEOUT_MS, skipDedup = false, ...fetchInit } = options;
  const method = String(fetchInit.method || 'GET').toUpperCase();
  const dedupKey = `${method}:${url}`;

  if (!skipDedup && method === 'GET') {
    const cached = inflightMap.get(dedupKey);
    if (cached && now - cached.timestamp < DEDUP_WINDOW_MS) {
      const res = await cached.promise;
      return res.clone();
    }
  }

  recordCall(url, method);
  const promise = executeWithRetry(url, fetchInit, timeoutMs);
  if (!skipDedup && method === 'GET') {
    inflightMap.set(dedupKey, { promise, timestamp: now });
    promise.finally(() => {
      const entry = inflightMap.get(dedupKey);
      if (entry?.promise === promise) {
        window.setTimeout(() => {
          if (inflightMap.get(dedupKey)?.promise === promise) {
            inflightMap.delete(dedupKey);
          }
        }, DEDUP_WINDOW_MS);
      }
    });
  }

  const res = await promise;
  return !skipDedup && method === 'GET' ? res.clone() : res;
}
