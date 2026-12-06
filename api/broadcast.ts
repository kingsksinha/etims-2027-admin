import {
  KV_AUDIT_KEY,
  KV_DELEGATES_KEY,
  KV_SUBMISSIONS_KEY,
  appendKvAuditEntry,
  getClientIp,
  getSession,
  hasKvConfig,
  listKvArray,
  setAdminCors,
} from './_utils.js';

const KV_BROADCAST_LOG_KEY = 'etims2027:broadcast_log';
const MAX_BATCH_EMAILS = 50;

const TEMPLATE_PRESETS: Record<string, { subject: string; html: string }> = {
  roomChange: {
    subject: 'Room Change: {{paperTitle}} - ETIMS 2027',
    html: `<div style="font-family:'Segoe UI',Arial,sans-serif;max-width:600px;margin:0 auto;color:#1C1917;">
  <h2 style="color:#7B1123;margin:0 0 12px;">Session Room Change</h2>
  <p style="margin:0 0 12px;">Dear <strong>{{fullName}}</strong> ({{delegateId}}),</p>
  <p style="margin:0 0 14px;">Your presentation "<strong>{{paperTitle}}</strong>" has been relocated:</p>
  <div style="background:#FAF8F5;border-left:4px solid #BF982E;padding:12px 16px;margin:16px 0;border-radius:0 8px 8px 0;">
    <strong>New Venue:</strong> {{newRoom}}<br/>
    <strong>Time:</strong> {{timeSlot}}<br/>
    <strong>Date:</strong> {{date}}
  </div>
  <p style="margin:0;color:#57534E;font-size:13px;">Please arrive 10 minutes early. Contact the ETIMS 2027 Secretariat for any questions.</p>
</div>`,
  },
  scheduleUpdate: {
    subject: 'Schedule Update - ETIMS 2027',
    html: `<div style="font-family:'Segoe UI',Arial,sans-serif;max-width:600px;margin:0 auto;color:#1C1917;">
  <h2 style="color:#7B1123;margin:0 0 12px;">Conference Schedule Update</h2>
  <p style="margin:0 0 12px;">Dear <strong>{{fullName}}</strong> ({{delegateId}}),</p>
  <p style="margin:0 0 14px;">The ETIMS 2027 conference schedule has been updated for delegates from <strong>{{institution}}</strong>.</p>
  <div style="background:#FAF8F5;border-left:4px solid #BF982E;padding:12px 16px;margin:16px 0;border-radius:0 8px 8px 0;">
    <strong>Dates:</strong> 23–24 July 2027<br/>
    <strong>Venue:</strong> NSIT Campus, Amhara, Bihta, Patna<br/>
    <strong>Portal:</strong> https://etims--2027.vercel.app/dates
  </div>
  <p style="margin:0;color:#57534E;font-size:13px;">Please check the portal for your latest session timings and check-in desk instructions.</p>
</div>`,
  },
  paymentReminder: {
    subject: 'Payment Verification Reminder ({{delegateId}}) - ETIMS 2027',
    html: `<div style="font-family:'Segoe UI',Arial,sans-serif;max-width:600px;margin:0 auto;color:#1C1917;">
  <h2 style="color:#7B1123;margin:0 0 12px;">Registration Payment Reminder</h2>
  <p style="margin:0 0 12px;">Dear <strong>{{fullName}}</strong>,</p>
  <p style="margin:0 0 14px;">Your UTR verification for Delegate Pass ID <strong>{{delegateId}}</strong> ({{category}}) is currently pending.</p>
  <div style="background:#FAF8F5;border-left:4px solid #BF982E;padding:12px 16px;margin:16px 0;border-radius:0 8px 8px 0;">
    Please complete your registration fee transfer and reply with your 12-character UTR reference if you have not already submitted it so we can issue your Official Delegate I-Card.
  </div>
  <p style="margin:0;color:#57534E;font-size:13px;">Ignore this notice if your payment was verified today.</p>
</div>`,
  },
};

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeBroadcastHtml(raw: string): string {
  return raw
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<\/?(iframe|object|embed|form|input|button|meta|link|base)\b[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1=$2#$2');
}

function substituteVars(
  template: string,
  vars: Record<string, string>,
  escapeValues: boolean
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => {
    const val = vars[key] ?? '';
    return escapeValues ? escapeHtml(val) : val;
  });
}

function wrapInEmailShell(subject: string, innerHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /></head>
<body style="margin:0;padding:24px 12px;background:#F5F1EA;font-family:'Segoe UI',Arial,sans-serif;color:#1C1917;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background:#FFFFFF;border:1px solid #E7E0D6;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background:#7B1123;padding:20px 24px;border-bottom:3px solid #BF982E;">
              <div style="font-size:10px;letter-spacing:1.5px;text-transform:uppercase;color:#F3D993;font-weight:700;">
                ETIMS 2027 &bull; Organizing Secretariat
              </div>
              <div style="margin-top:4px;font-size:18px;font-weight:800;color:#FFFFFF;">
                ${escapeHtml(subject)}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;font-size:14px;line-height:1.6;color:#1C1917;">
              ${innerHtml}
            </td>
          </tr>
          <tr>
            <td style="background:#FAF8F5;border-top:1px solid #E7E0D6;padding:14px 24px;font-size:11.5px;color:#57534E;text-align:center;">
              Netaji Subhas Institute of Technology (NSIT), Bihta, Patna &bull; 23–24 July 2027 &bull; etims2027@nsiterp.in
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function extractSenderEmail(raw: string): string {
  const match = raw.match(/<([^>]+)>/);
  return (match ? match[1] : raw).trim();
}

async function sendSingleBroadcastEmail(
  toEmail: string,
  subject: string,
  html: string
): Promise<boolean> {
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!brevoKey && !resendKey) return false;

  const signal = AbortSignal.timeout(4500);
  if (brevoKey) {
    const senderRaw =
      process.env.BROADCAST_FROM_EMAIL?.trim() ||
      process.env.BREVO_SENDER_EMAIL?.trim() ||
      process.env.OTP_FROM_EMAIL?.trim() ||
      'etims2027@gmail.com';
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': brevoKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender: { name: 'ETIMS 2027', email: extractSenderEmail(senderRaw) },
        to: [{ email: toEmail }],
        subject,
        htmlContent: html,
      }),
      signal,
    });
    return res.ok;
  }

  const fromEmail =
    process.env.BROADCAST_FROM_EMAIL?.trim() ||
    process.env.OTP_FROM_EMAIL?.trim() ||
    'ETIMS 2027 <noreply@nsiterp.in>';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: fromEmail, to: [toEmail], subject, html }),
    signal,
  });
  return res.ok;
}

interface ResolvedRecipient {
  email: string;
  fullName: string;
  delegateId: string;
  institution: string;
  category: string;
  paperTitle?: string;
}

async function resolveRecipients(targetAudience: string): Promise<ResolvedRecipient[]> {
  const delegates = await listKvArray(KV_DELEGATES_KEY);
  const validDelegates = delegates.filter(
    (d: any) => typeof d?.email === 'string' && d.email.includes('@')
  );

  if (targetAudience.startsWith('track-')) {
    const trackCode = targetAudience.replace('track-', '').trim().toUpperCase();
    const trackNum = trackCode.replace(/^T/, '');
    const submissions = await listKvArray(KV_SUBMISSIONS_KEY);
    const matchedSubs = submissions.filter((s: any) => {
      const tid = String(s?.trackId || '').toUpperCase();
      const tTitle = String(s?.trackTitle || '').toUpperCase();
      return (
        tid === trackCode ||
        tid === `TRACK-${trackNum}` ||
        tid === trackNum ||
        tTitle.includes(trackCode)
      );
    });
    const seen = new Set<string>();
    const out: ResolvedRecipient[] = [];
    for (const s of matchedSubs) {
      const email = String(s?.email || '').trim().toLowerCase();
      if (!email || !email.includes('@') || seen.has(email)) continue;
      seen.add(email);
      const matchedDel = validDelegates.find(
        (d: any) => String(d?.email || '').trim().toLowerCase() === email
      );
      out.push({
        email,
        fullName: String(s?.authorName || matchedDel?.fullName || 'Author'),
        delegateId: String(s?.trackingId || matchedDel?.delegateId || 'ETIMS27'),
        institution: String(s?.institution || matchedDel?.institution || 'NSIT Bihta'),
        category: String(matchedDel?.category || 'Author'),
        paperTitle: String(s?.paperTitle || ''),
      });
    }
    return out;
  }

  let filtered = validDelegates;
  if (targetAudience === 'verified') {
    filtered = validDelegates.filter((d: any) => d?.utrVerified === true);
  } else if (targetAudience === 'pending') {
    filtered = validDelegates.filter((d: any) => d?.utrVerified !== true);
  } else if (targetAudience === 'faculty') {
    filtered = validDelegates.filter((d: any) => {
      const cat = String(d?.category || '').toLowerCase();
      const badge = String(d?.badge || '').toLowerCase();
      return cat.includes('faculty') || badge.includes('faculty');
    });
  } else if (targetAudience === 'ug-students') {
    filtered = validDelegates.filter((d: any) => {
      const cat = String(d?.category || '').trim();
      const badge = String(d?.badge || '').trim();
      return cat === 'UG Students' || badge === 'Undergraduate';
    });
  }

  const seen = new Set<string>();
  const recipients: ResolvedRecipient[] = [];
  for (const d of filtered) {
    const email = String(d.email || '').trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    recipients.push({
      email,
      fullName: String(d.fullName || 'Delegate'),
      delegateId: String(d.delegateId || 'ETIMS27'),
      institution: String(d.institution || ''),
      category: String(d.category || d.badge || 'Delegate'),
    });
  }
  return recipients;
}

export default async function handler(req: any, res: any) {
  setAdminCors(req, res);
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  const session = getSession(req);
  if (!session) {
    res.status(401).json({ success: false, message: 'Unauthorized Secretariat access.' });
    return;
  }

  const canBroadcast =
    session.isSuperAdmin ||
    session.role === 'admin' ||
    (Array.isArray(session.permissions) && session.permissions.includes('broadcast' as any));
  if (!canBroadcast) {
    res.status(403).json({ success: false, message: 'Forbidden: Broadcast permission required.' });
    return;
  }

  try {
    if (req.method === 'GET') {
      const history = await listKvArray(KV_BROADCAST_LOG_KEY);
      res.status(200).json({
        success: true,
        cloudSynced: hasKvConfig(),
        history,
        rateLimitMax: MAX_BATCH_EMAILS,
      });
      return;
    }

    if (req.method === 'POST') {
      const { subject, htmlContent, targetAudience, templateId, variables } = req.body || {};
      const tpl = templateId ? TEMPLATE_PRESETS[String(templateId)] : undefined;
      const rawSubject = String(subject || tpl?.subject || '').trim();
      const rawHtml = String(htmlContent || tpl?.html || '').trim();
      const audience = String(targetAudience || 'all').trim();

      if (!rawSubject || rawSubject.length > 100) {
        res.status(400).json({
          success: false,
          message: 'Subject is required and must be 100 characters or less.',
        });
        return;
      }
      if (!rawHtml) {
        res.status(400).json({ success: false, message: 'Message body is required.' });
        return;
      }

      const sanitizedHtml = sanitizeBroadcastHtml(rawHtml);
      const recipients = await resolveRecipients(audience);
      const totalEligible = recipients.length;
      const batch = recipients.slice(0, MAX_BATCH_EMAILS);
      const queuedCount = Math.max(0, totalEligible - batch.length);

      const hasProvider = Boolean(
        process.env.BREVO_API_KEY?.trim() || process.env.RESEND_API_KEY?.trim()
      );
      let sentCount = 0;
      const deliveryResults: Array<{ email: string; ok: boolean }> = [];

      if (hasProvider && batch.length > 0) {
        for (const r of batch) {
          const mergedVars: Record<string, string> = {
            ...(variables && typeof variables === 'object' ? variables : {}),
            fullName: r.fullName,
            delegateId: r.delegateId,
            institution: r.institution,
            category: r.category,
            paperTitle: r.paperTitle || String(variables?.paperTitle || 'Your Presentation'),
          };
          const subjBase = substituteVars(rawSubject, mergedVars, false);
          const finalSubject = subjBase.startsWith('[ETIMS 2027]')
            ? subjBase
            : `[ETIMS 2027] ${subjBase}`;
          const bodyHtml = substituteVars(sanitizedHtml, mergedVars, true);
          const fullHtml = wrapInEmailShell(subjBase, bodyHtml);
          const ok = await sendSingleBroadcastEmail(r.email, finalSubject, fullHtml).catch(
            () => false
          );
          if (ok) sentCount += 1;
          deliveryResults.push({ email: r.email, ok });
        }
      }

      const broadcastId = `bc_${Date.now()}`;
      const status = !hasProvider
        ? 'no_email_provider'
        : totalEligible === 0
        ? 'no_recipients'
        : queuedCount > 0
        ? 'partial_batch'
        : sentCount === batch.length
        ? 'sent'
        : 'partial_failure';

      const broadcastEntry = {
        id: broadcastId,
        timestamp: new Date().toISOString(),
        senderEmail: session.email,
        subject: rawSubject,
        targetAudience: audience,
        recipientCount: totalEligible,
        sentCount,
        queuedCount,
        status,
        htmlContent: sanitizedHtml,
        deliveryResults,
      };

      await appendKvAuditEntry(broadcastEntry, 100, KV_BROADCAST_LOG_KEY);
      await appendKvAuditEntry(
        {
          id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: broadcastEntry.timestamp,
          actor: session.email,
          ip: getClientIp(req),
          action: 'BROADCAST_SENT',
          targetId: broadcastId,
          detail: `Subject: "${rawSubject}" | Audience: ${audience} | Sent: ${sentCount}/${totalEligible}${queuedCount > 0 ? ` (${queuedCount} queued)` : ''}`,
        },
        100,
        KV_AUDIT_KEY
      );

      res.status(200).json({
        success: true,
        sentCount,
        queuedCount,
        totalEligible,
        broadcastId,
        status,
        entry: broadcastEntry,
      });
      return;
    }

    res.status(405).json({ success: false, message: 'Method Not Allowed' });
  } catch (err) {
    console.error('[admin api/broadcast error]', err);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
