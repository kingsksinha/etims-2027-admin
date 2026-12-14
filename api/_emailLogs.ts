import crypto from 'node:crypto';
import { hasKvConfig, isProductionEnv, kvRequest } from './_utils.js';

export const KV_EMAIL_LOGS_KEY = 'etims:email_logs';
const MAX_EMAIL_LOGS = 500;

export type EmailTemplateType =
  | 'CERTIFICATE'
  | 'VERIFIED_PASS'
  | 'UTR_REJECTED'
  | 'MANUSCRIPT_STATUS'
  | 'FACULTY_INVITE'
  | 'GENERAL';

export type EmailDeliveryStatus = 'sent' | 'failed' | 'bounced';

export interface EmailLogEntry {
  id: string;
  to: string;
  passId?: string;
  template: EmailTemplateType;
  subject: string;
  status: EmailDeliveryStatus;
  providerId?: string;
  error?: string;
  attempts: number;
  timestamp: string;
}

const LOCAL_EMAIL_LOGS: EmailLogEntry[] = [];

export async function logEmailAttempt(
  input: Omit<EmailLogEntry, 'id' | 'timestamp' | 'attempts'> & {
    id?: string;
    timestamp?: string;
    attempts?: number;
  }
): Promise<EmailLogEntry> {
  const entry: EmailLogEntry = {
    id: input.id || `eml_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    to: String(input.to || '').trim().toLowerCase(),
    passId: input.passId ? String(input.passId).trim() : undefined,
    template: input.template || 'GENERAL',
    subject: String(input.subject || ''),
    status: input.status,
    providerId: input.providerId,
    error: input.error,
    attempts: Math.max(1, Number(input.attempts ?? 1)),
    timestamp: input.timestamp || new Date().toISOString(),
  };

  if (!hasKvConfig()) {
    if (!isProductionEnv()) {
      LOCAL_EMAIL_LOGS.unshift(entry);
      if (LOCAL_EMAIL_LOGS.length > MAX_EMAIL_LOGS) LOCAL_EMAIL_LOGS.length = MAX_EMAIL_LOGS;
    }
    return entry;
  }

  try {
    await kvRequest('/pipeline', {
      method: 'POST',
      body: JSON.stringify([
        ['LPUSH', KV_EMAIL_LOGS_KEY, JSON.stringify(entry)],
        ['LTRIM', KV_EMAIL_LOGS_KEY, 0, MAX_EMAIL_LOGS - 1],
      ]),
    });
  } catch (err) {
    console.warn('[emailLogs] logEmailAttempt failed', err);
  }
  return entry;
}

export async function getEmailLogs(limit = MAX_EMAIL_LOGS): Promise<EmailLogEntry[]> {
  const cap = Math.min(MAX_EMAIL_LOGS, Math.max(1, limit));
  if (!hasKvConfig()) {
    return !isProductionEnv() ? LOCAL_EMAIL_LOGS.slice(0, cap) : [];
  }

  try {
    const data = await kvRequest(
      `/lrange/${encodeURIComponent(KV_EMAIL_LOGS_KEY)}/0/${cap - 1}`
    );
    const rawList = Array.isArray(data?.result) ? data.result : [];
    const parsed: EmailLogEntry[] = [];
    for (const item of rawList) {
      try {
        const obj = typeof item === 'string' ? JSON.parse(item) : item;
        if (obj && typeof obj.id === 'string') parsed.push(obj as EmailLogEntry);
      } catch {
        // skip malformed entry
      }
    }
    return parsed;
  } catch (err) {
    console.warn('[emailLogs] getEmailLogs failed', err);
    return [];
  }
}

export async function updateEmailLogStatus(
  logId: string,
  patch: Partial<Pick<EmailLogEntry, 'to' | 'status' | 'providerId' | 'error' | 'attempts' | 'timestamp'>>
): Promise<EmailLogEntry | null> {
  if (!hasKvConfig()) {
    if (!isProductionEnv()) {
      const idx = LOCAL_EMAIL_LOGS.findIndex((e) => e.id === logId);
      if (idx === -1) return null;
      const updated = { ...LOCAL_EMAIL_LOGS[idx], ...patch };
      LOCAL_EMAIL_LOGS[idx] = updated;
      return updated;
    }
    return null;
  }

  try {
    const logs = await getEmailLogs(MAX_EMAIL_LOGS);
    const idx = logs.findIndex((e) => e.id === logId);
    if (idx === -1) return null;
    const updated: EmailLogEntry = { ...logs[idx], ...patch };
    await kvRequest('/pipeline', {
      method: 'POST',
      body: JSON.stringify([['LSET', KV_EMAIL_LOGS_KEY, idx, JSON.stringify(updated)]]),
    });
    return updated;
  } catch (err) {
    console.warn('[emailLogs] updateEmailLogStatus failed', err);
    return null;
  }
}

export async function getFailedEmailCount(): Promise<number> {
  const logs = await getEmailLogs(MAX_EMAIL_LOGS);
  return logs.filter((e) => e.status === 'failed' || e.status === 'bounced').length;
}
