import {
  logEmailAttempt,
  updateEmailLogStatus,
  type EmailLogEntry,
  type EmailTemplateType,
} from './_emailLogs.js';

export interface SendEmailAttachment {
  name: string;
  contentBase64: string;
}

export interface SendAndLogEmailOptions {
  to: string;
  subject: string;
  html: string;
  template: EmailTemplateType;
  passId?: string;
  fromOverride?: string;
  senderName?: string;
  attachments?: SendEmailAttachment[];
  retryLog?: EmailLogEntry;
}

export interface SendAndLogEmailResult {
  ok: boolean;
  providerId?: string;
  error?: string;
  log?: EmailLogEntry | null;
}

function extractSenderEmail(raw: string): string {
  const match = raw.match(/<([^>]+)>/);
  return (match ? match[1] : raw).trim();
}

export async function sendAndLogEmail(
  opts: SendAndLogEmailOptions
): Promise<SendAndLogEmailResult> {
  const toEmail = String(opts.to || '').trim().toLowerCase();
  if (!toEmail || !toEmail.includes('@')) {
    const error = 'Invalid recipient email address.';
    const log = opts.retryLog
      ? await updateEmailLogStatus(opts.retryLog.id, {
          to: toEmail || opts.retryLog.to,
          status: 'failed',
          error,
          attempts: opts.retryLog.attempts + 1,
          timestamp: new Date().toISOString(),
        })
      : await logEmailAttempt({
          to: toEmail,
          passId: opts.passId,
          template: opts.template,
          subject: opts.subject,
          status: 'failed',
          error,
        });
    return { ok: false, error, log };
  }

  const brevoKey = process.env.BREVO_API_KEY?.trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!brevoKey && !resendKey) {
    const error = 'No email provider configured (BREVO_API_KEY / RESEND_API_KEY missing).';
    const log = opts.retryLog
      ? await updateEmailLogStatus(opts.retryLog.id, {
          to: toEmail,
          status: 'failed',
          error,
          attempts: opts.retryLog.attempts + 1,
          timestamp: new Date().toISOString(),
        })
      : await logEmailAttempt({
          to: toEmail,
          passId: opts.passId,
          template: opts.template,
          subject: opts.subject,
          status: 'failed',
          error,
        });
    return { ok: false, error, log };
  }

  try {
    const signal = AbortSignal.timeout(5000);
    let ok = false;
    let providerId: string | undefined;
    let errorMsg: string | undefined;

    if (brevoKey) {
      const senderRaw =
        opts.fromOverride?.trim() ||
        process.env.BREVO_SENDER_EMAIL?.trim() ||
        process.env.OTP_FROM_EMAIL?.trim() ||
        'etims2027@gmail.com';
      const mailRes = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': brevoKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender: { name: opts.senderName || 'ETIMS 2027', email: extractSenderEmail(senderRaw) },
          to: [{ email: toEmail }],
          subject: opts.subject,
          htmlContent: opts.html,
          ...(opts.attachments && opts.attachments.length > 0
            ? {
                attachment: opts.attachments.map((a) => ({
                  name: a.name,
                  content: a.contentBase64,
                })),
              }
            : {}),
        }),
        signal,
      });
      const resJson = await mailRes.json().catch(() => ({}));
      ok = mailRes.ok;
      providerId = resJson?.messageId ? String(resJson.messageId) : undefined;
      if (!ok) {
        errorMsg = resJson?.message || `Brevo HTTP ${mailRes.status}`;
      }
    } else {
      const fromEmail =
        opts.fromOverride?.trim() ||
        process.env.OTP_FROM_EMAIL?.trim() ||
        'ETIMS 2027 <noreply@nsiterp.in>';
      const mailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: fromEmail,
          to: [toEmail],
          subject: opts.subject,
          html: opts.html,
          ...(opts.attachments && opts.attachments.length > 0
            ? {
                attachments: opts.attachments.map((a) => ({
                  filename: a.name,
                  content: a.contentBase64,
                })),
              }
            : {}),
        }),
        signal,
      });
      const resJson = await mailRes.json().catch(() => ({}));
      ok = mailRes.ok;
      providerId = resJson?.id ? String(resJson.id) : undefined;
      if (!ok) {
        errorMsg = resJson?.message || `Resend HTTP ${mailRes.status}`;
      }
    }

    const log = opts.retryLog
      ? await updateEmailLogStatus(opts.retryLog.id, {
          to: toEmail,
          status: ok ? 'sent' : 'failed',
          providerId: ok ? providerId : opts.retryLog.providerId,
          error: ok ? undefined : errorMsg,
          attempts: opts.retryLog.attempts + 1,
          timestamp: new Date().toISOString(),
        })
      : await logEmailAttempt({
          to: toEmail,
          passId: opts.passId,
          template: opts.template,
          subject: opts.subject,
          status: ok ? 'sent' : 'failed',
          providerId,
          error: errorMsg,
        });

    return ok ? { ok: true, providerId, log } : { ok: false, error: errorMsg, log };
  } catch (err: any) {
    const errorMsg = err instanceof Error ? err.message : String(err || 'Email request failed');
    const log = opts.retryLog
      ? await updateEmailLogStatus(opts.retryLog.id, {
          to: toEmail,
          status: 'failed',
          error: errorMsg,
          attempts: opts.retryLog.attempts + 1,
          timestamp: new Date().toISOString(),
        })
      : await logEmailAttempt({
          to: toEmail,
          passId: opts.passId,
          template: opts.template,
          subject: opts.subject,
          status: 'failed',
          error: errorMsg,
        });
    return { ok: false, error: errorMsg, log };
  }
}
