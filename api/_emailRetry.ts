import { sendReviewStageEmail, sendPlagiarismResultEmail } from './_plagiarismMail.js';
import { sendCertificateEmail, sendDelegateReceiptEmail } from './_delegateMail.js';
import type { EmailLogEntry } from './_emailLogs.js';
import { sendAndLogEmail, type SendAndLogEmailResult } from './_mailer.js';
import {
  KV_AUDIT_KEY,
  KV_DELEGATES_KEY,
  KV_SUBMISSIONS_KEY,
  appendKvAuditEntry,
  getClientIp,
  listKvArray,
  patchKvItem,
  type SessionPayload,
} from './_utils.js';

export function hasEmailLogAccess(session: SessionPayload | null): boolean {
  if (!session) return false;
  if (session.isSuperAdmin || session.role === 'admin') return true;
  if (Array.isArray(session.permissions)) {
    return (
      session.permissions.includes('audit') ||
      session.permissions.includes('delegates')
    );
  }
  return session.role !== 'reviewer';
}

export async function retryEmailLogEntry(
  log: EmailLogEntry,
  session: SessionPayload,
  req: any,
  updatedEmail?: string
): Promise<SendAndLogEmailResult> {
  const cleanNewEmail =
    typeof updatedEmail === 'string' && updatedEmail.trim().includes('@')
      ? updatedEmail.trim().toLowerCase()
      : undefined;
  const targetEmail = cleanNewEmail || log.to;

  let result: SendAndLogEmailResult;

  if (log.template === 'MANUSCRIPT_STATUS') {
    const paper = (await listKvArray(KV_SUBMISSIONS_KEY)).find(s => s.trackingId === log.passId);
    if (!paper || targetEmail.toLowerCase() !== String(paper.email).trim().toLowerCase()) {
      return { ok: false, error: 'Retry only to the corresponding author on file.' };
    }
    result = log.subject.startsWith('Plagiarism Screening ')
      ? await sendPlagiarismResultEmail(paper, paper.similarityScore, log)
      : await sendReviewStageEmail(paper, log);
  } else if (log.passId) {
    const delegates = await listKvArray(KV_DELEGATES_KEY);
    let delegate = delegates.find(
      (d: any) => String(d?.delegateId || '').trim() === String(log.passId).trim()
    );

    if (log.template === 'CERTIFICATE') {
      if (!delegate || targetEmail.toLowerCase() !== String(delegate.email).trim().toLowerCase())
        return {ok:false,error:'Retry only to the registered address.'};
      result = await sendCertificateEmail(delegate, log);
    } else if (delegate) {
      if (cleanNewEmail && cleanNewEmail !== String(delegate.email || '').trim().toLowerCase()) {
        const patched = await patchKvItem(KV_DELEGATES_KEY, 'delegateId', delegate.delegateId, {
          email: cleanNewEmail,
        });
        if (patched) delegate = patched;
      }
      result = await sendDelegateReceiptEmail(delegate, {
        retryLog: log,
        overrideEmail: targetEmail,
      });
    } else {
      result = await sendAndLogEmail({
        to: targetEmail,
        subject: log.subject,
        html: `<p>Resent notification from ETIMS 2027 Secretariat (Ref: <strong>${log.passId}</strong>).</p>`,
        template: log.template,
        passId: log.passId,
        retryLog: log,
      });
    }
  } else {
    result = await sendAndLogEmail({
      to: targetEmail,
      subject: log.subject,
      html: `<p>Resent notification from ETIMS 2027 Secretariat.</p>`,
      template: log.template,
      retryLog: log,
    });
  }

  await appendKvAuditEntry(
    {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      actor: session.email,
      ip: getClientIp(req),
      action: result.ok ? 'EMAIL_RETRY_SENT' : 'EMAIL_RETRY_FAILED',
      targetId: log.passId || log.id,
      detail: `To: ${targetEmail}${cleanNewEmail ? ` (updated from ${log.to})` : ''} | Status: ${
        result.ok ? 'sent' : `failed (${result.error || 'unknown'})`
      }`,
    },
    100,
    KV_AUDIT_KEY
  );

  return result;
}
