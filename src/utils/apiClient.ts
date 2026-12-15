import type { AdminUser, AuditLogEntry, ReviewStatus, StoredDelegate, StoredSubmission } from '../types';
import { guardedFetch } from './apiGuard';

export async function checkSession(): Promise<AdminUser | null> {
  try {
    const res = await guardedFetch('/api/auth', { credentials: 'include' });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.authenticated ? data.user : null;
  } catch {
    return null;
  }
}

export async function loginAdmin(
  email: string,
  password: string
): Promise<{ ok: boolean; user?: AdminUser; message?: string }> {
  const res = await guardedFetch('/api/auth', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { ok: false, message: data?.message || 'Invalid Secretariat credentials.' };
  }
  return { ok: true, user: data.user };
}

export async function logoutAdmin(): Promise<void> {
  await guardedFetch('/api/auth', { method: 'DELETE', credentials: 'include' }).catch(() => {});
}

export async function fetchCloudDelegates(): Promise<{
  cloudSynced: boolean;
  delegates: StoredDelegate[];
}> {
  const res = await guardedFetch('/api/delegates', { credentials: 'include', skipDedup: true, cache:'no-store' });
  if (!res.ok) return { cloudSynced: false, delegates: [] };
  const data = await res.json();
  return {
    cloudSynced: Boolean(data?.cloudSynced),
    delegates: Array.isArray(data?.delegates) ? data.delegates : [],
  };
}

export async function patchDelegateRecord(
  delegateId: string,
  patch: Partial<
    Pick<
      StoredDelegate,
      'paymentVersion' | 'utrVerified' | 'utrVerifiedAt' | 'checkedInDay1' | 'checkedInDay2' | 'checkedInAt'
    >
  >
): Promise<boolean> {
  const res = await guardedFetch('/api/delegates', {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ delegateId, ...patch }),
  });
  return res.ok;
}

export async function sendDelegatePassEmail(
  delegateId: string
): Promise<{ ok: boolean; message: string }> {
  const res = await guardedFetch('/api/delegates', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'email_pass', delegateId }),
  });
  const data = await res.json().catch(() => ({}));
  return {
    ok: res.ok && Boolean(data?.success),
    message: data?.message || (res.ok ? 'Pass emailed successfully.' : 'Failed to email pass.'),
  };
}

export async function auditDelegatePhotos(): Promise<{
  ok: boolean;
  scannedCount: number;
  flaggedCount: number;
  flaggedIds: string[];
}> {
  const res = await guardedFetch('/api/delegates', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'audit_photos' }),
  });
  const data = await res.json().catch(() => ({}));
  return {
    ok: res.ok && Boolean(data?.success),
    scannedCount: Number(data?.scannedCount || 0),
    flaggedCount: Number(data?.flaggedCount || 0),
    flaggedIds: Array.isArray(data?.flaggedIds) ? data.flaggedIds : [],
  };
}

export async function fetchBroadcastHistory(): Promise<{
  ok: boolean;
  history: import('../types').BroadcastLogEntry[];
  rateLimitMax: number;
}> {
  const res = await guardedFetch('/api/broadcast', { credentials: 'include' });
  if (!res.ok) return { ok: false, history: [], rateLimitMax: 50 };
  const data = await res.json().catch(() => ({}));
  return {
    ok: Boolean(data?.success),
    history: Array.isArray(data?.history) ? data.history : [],
    rateLimitMax: Number(data?.rateLimitMax || 50),
  };
}

export async function sendBroadcastAnnouncement(payload: {
  subject: string;
  htmlContent: string;
  targetAudience: string;
  templateId?: string;
  variables?: Record<string, string>;
}): Promise<{
  ok: boolean;
  sentCount: number;
  queuedCount: number;
  totalEligible: number;
  broadcastId?: string;
  status?: string;
  message?: string;
}> {
  const res = await guardedFetch('/api/broadcast', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return {
    ok: res.ok && Boolean(data?.success),
    sentCount: Number(data?.sentCount || 0),
    queuedCount: Number(data?.queuedCount || 0),
    totalEligible: Number(data?.totalEligible || 0),
    broadcastId: data?.broadcastId,
    status: data?.status,
    message: data?.message,
  };
}

export async function fetchEmailLogs(): Promise<{
  ok: boolean;
  logs: import('../types').EmailDeliveryLogEntry[];
  counts: import('../types').EmailLogCounts;
}> {
  const res = await guardedFetch('/api/admin/email-logs', { credentials: 'include' });
  if (!res.ok) {
    return { ok: false, logs: [], counts: { total: 0, sent: 0, failed: 0, bounced: 0 } };
  }
  const data = await res.json().catch(() => ({}));
  return {
    ok: Boolean(data?.success),
    logs: Array.isArray(data?.logs) ? data.logs : [],
    counts: data?.counts || { total: 0, sent: 0, failed: 0, bounced: 0 },
  };
}

export async function retryEmailLog(
  logId: string,
  updatedEmail?: string
): Promise<{ ok: boolean; message: string }> {
  const res = await guardedFetch('/api/admin/email-logs/retry', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ logId, ...(updatedEmail ? { updatedEmail } : {}) }),
  });
  const data = await res.json().catch(() => ({}));
  return {
    ok: res.ok && Boolean(data?.success),
    message: data?.message || (res.ok ? 'Email resent.' : 'Retry failed.'),
  };
}

export async function retryAllFailedEmails(): Promise<{
  ok: boolean;
  attempted: number;
  succeeded: number;
  stillFailed: number;
}> {
  const res = await guardedFetch('/api/admin/email-logs/retry-all', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });
  const data = await res.json().catch(() => ({}));
  return {
    ok: res.ok && Boolean(data?.success),
    attempted: Number(data?.attempted || 0),
    succeeded: Number(data?.succeeded || 0),
    stillFailed: Number(data?.stillFailed || 0),
  };
}

export async function fetchCloudSubmissions(): Promise<{
  cloudSynced: boolean;
  submissions: StoredSubmission[];
}> {
  const res = await guardedFetch('/api/submissions', { credentials: 'include' });
  if (!res.ok) return { cloudSynced: false, submissions: [] };
  const data = await res.json();
  return {
    cloudSynced: Boolean(data?.cloudSynced),
    submissions: Array.isArray(data?.submissions) ? data.submissions : [],
  };
}

export async function patchSubmissionStatus(
  trackingId: string,
  reviewStatus: ReviewStatus
): Promise<'sent' | 'failed' | 'unchanged' | 'unknown'> {
  const res = await guardedFetch('/api/submissions', {
    timeoutMs: 15000,
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trackingId, reviewStatus }),
  });
  if (!res.ok) throw new Error('Status update failed');
  const data = await res.json();
  if (!data.success) throw new Error('Status update failed');
  return data.statusEmail ?? 'unknown';
}

export async function patchSubmissionSimilarity(
  trackingId: string,
  similarityScore: number,
  autoAdvance = false
): Promise<{ ok: boolean; submission?: StoredSubmission; plagiarismEmailSent?: boolean }> {
  const res = await guardedFetch('/api/submissions', {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trackingId, similarityScore, autoAdvance }),
  });
  const data = await res.json().catch(() => ({}));
  return {
    ok: res.ok && Boolean(data?.success),
    submission: data?.submission,
    plagiarismEmailSent: Boolean(data?.plagiarismEmailSent),
  };
}

export async function bulkImportSimilarityScores(
  entries: Array<{ trackingId: string; similarityScore: number }>,
  autoAdvance: boolean
): Promise<{
  ok: boolean;
  updatedCount: number;
  advancedCount: number;
  emailsSent: number;
  emailsFailed: number;
  submissions?: StoredSubmission[];
  message?: string;
}> {
  const res = await guardedFetch('/api/submissions', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'bulk_similarity', entries, autoAdvance }),
  });
  const data = await res.json().catch(() => ({}));
  return {
    ok: res.ok && Boolean(data?.success),
    updatedCount: Number(data?.updatedCount || 0),
    advancedCount: Number(data?.advancedCount || 0),
    emailsSent: Number(data?.emailsSent || 0),
    emailsFailed: Number(data?.emailsFailed || 0),
    submissions: Array.isArray(data?.submissions) ? data.submissions : undefined,
    message: data?.message,
  };
}

export async function deleteDelegateRecord(delegateId: string): Promise<boolean> {
  const res = await guardedFetch('/api/delegates', {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ delegateId }),
  });
  return res.ok;
}

export async function deleteSubmissionRecord(trackingId: string): Promise<boolean> {
  const res = await guardedFetch('/api/submissions', {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trackingId }),
  });
  return res.ok;
}

export async function fetchAuditLog(): Promise<AuditLogEntry[]> {
  try {
    const res = await guardedFetch('/api/audit', { credentials: 'include' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.entries) ? data.entries : [];
  } catch {
    return [];
  }
}

export function appendAuditLog(entry: AuditLogEntry): void {
  guardedFetch('/api/audit', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entry),
  }).catch(() => {});
}
