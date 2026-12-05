import {
  deleteKvItem,
  deleteKvKey,
  getSession,
  hasKvConfig,
  KV_DELEGATES_KEY,
  listKvArray,
  patchKvItem,
  setAdminCors,
} from './_utils.js';

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function extractSenderEmail(raw: string): string {
  const match = raw.match(/<([^>]+)>/);
  return (match ? match[1] : raw).trim();
}

async function sendPaymentReceiptEmail(delegate: any): Promise<boolean> {
  try {
    const toEmail = String(delegate?.email || '').trim().toLowerCase();
    if (!toEmail || !toEmail.includes('@')) return false;

    const brevoKey = process.env.BREVO_API_KEY?.trim();
    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (!brevoKey && !resendKey) return false;

    const subject = `Official Payment Receipt & Pass Confirmed — ${delegate.delegateId} (ETIMS 2027)`;
    const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#FAF8F5;font-family:'Segoe UI',Arial,sans-serif;color:#1C1917;">
  <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E7E0D6;border-radius:16px;overflow:hidden;">
    <div style="background:#7B1123;padding:20px 24px;color:#FFFFFF;">
      <div style="font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#F3D993;font-weight:700;">
        ETIMS 2027 &bull; Official Finance Receipt
      </div>
      <h1 style="margin:6px 0 0;font-size:20px;font-weight:800;">Payment Verified &amp; Receipt Issued</h1>
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.6;color:#44403C;">
      <p style="margin:0 0 12px;">Dear <strong>${escapeHtml(delegate.fullName || 'Delegate')}</strong>,</p>
      <p style="margin:0 0 16px;">Your conference registration payment has been verified by the <strong>ETIMS 2027 Finance Desk</strong>. Please keep this email as your official payment receipt.</p>
      <div style="background:#FAF8F5;border:1px solid #BF982E;border-radius:12px;padding:16px;margin-bottom:16px;">
        <div style="font-size:11px;text-transform:uppercase;color:#78716C;font-weight:700;">Confirmed Delegate Pass ID</div>
        <div style="font-family:Consolas,monospace;font-size:20px;font-weight:900;color:#7B1123;margin:4px 0 10px;">${escapeHtml(delegate.delegateId)}</div>
        <div style="font-size:13px;"><strong>Delegate Name:</strong> ${escapeHtml(delegate.fullName)}</div>
        <div style="font-size:13px;"><strong>Institution:</strong> ${escapeHtml(delegate.institution)}</div>
        <div style="font-size:13px;"><strong>Category:</strong> ${escapeHtml(delegate.category)} (${escapeHtml(delegate.badge)})</div>
        <div style="font-size:13px;"><strong>Amount Paid:</strong> ${escapeHtml(delegate.feeAmount)}</div>
        <div style="font-size:13px;"><strong>Payment Mode:</strong> ${escapeHtml(delegate.paymentMode)}</div>
        <div style="font-size:13px;"><strong>UTR / Reference:</strong> ${escapeHtml(delegate.utrNumber || 'Desk')}</div>
        <div style="font-size:13px;"><strong>Verified At:</strong> ${escapeHtml(delegate.utrVerifiedAt || new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }))}</div>
        <div style="font-size:13px;color:#047857;font-weight:700;margin-top:6px;">Status: PAID &amp; VERIFIED</div>
      </div>
      <p style="margin:0;font-size:13px;color:#57534E;">
        <strong>Conference Venue:</strong> Netaji Subhas Institute of Technology (NSIT), Amhara, Bihta, Patna, Bihar &bull; <strong>Dates:</strong> 23–24 July 2027.
      </p>
    </div>
    <div style="background:#FAF8F5;border-top:1px solid #E7E0D6;padding:14px 24px;font-size:12px;color:#57534E;">
      Organizing Secretariat: Dr. Atif Hussain &bull; etims2027@nsiterp.in &bull; +91 83402 58426
    </div>
  </div>
</body>
</html>`;

    const signal = AbortSignal.timeout(4000);
    if (brevoKey) {
      const senderRaw =
        process.env.BREVO_SENDER_EMAIL?.trim() ||
        process.env.OTP_FROM_EMAIL?.trim() ||
        'etims2027@gmail.com';
      const mailRes = await fetch('https://api.brevo.com/v3/smtp/email', {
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
      return mailRes.ok;
    }

    const fromEmail = process.env.OTP_FROM_EMAIL?.trim() || 'ETIMS 2027 <noreply@nsiterp.in>';
    const mailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: fromEmail, to: [toEmail], subject, html }),
      signal,
    });
    return mailRes.ok;
  } catch (err: any) {
    console.warn('[admin/delegates receipt email error]', err?.message || err);
    return false;
  }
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
  const canAccessDelegates =
    session.isSuperAdmin ||
    (Array.isArray(session.permissions)
      ? session.permissions.includes('delegates') || session.permissions.includes('checkin')
      : session.role !== 'reviewer');
  if (!canAccessDelegates) {
    res.status(403).json({ success: false, message: 'Forbidden: Secretariat Finance access required.' });
    return;
  }

  try {
    if (req.method === 'GET') {
      const delegates = await listKvArray(KV_DELEGATES_KEY);
      res.status(200).json({ success: true, cloudSynced: hasKvConfig(), delegates });
      return;
    }

    if (req.method === 'PATCH') {
      const { delegateId, utrVerified, utrVerifiedAt, checkedInDay1, checkedInDay2, checkedInAt } =
        req.body || {};
      if (!delegateId || typeof delegateId !== 'string') {
        res.status(400).json({ success: false, message: 'delegateId is required.' });
        return;
      }

      const patch: Record<string, any> = {};
      if (typeof utrVerified === 'boolean') {
        patch.utrVerified = utrVerified;
        patch.utrVerifiedAt = utrVerifiedAt ? String(utrVerifiedAt) : undefined;
      }
      if (typeof checkedInDay1 === 'boolean') {
        patch.checkedInDay1 = checkedInDay1;
      }
      if (typeof checkedInDay2 === 'boolean') {
        patch.checkedInDay2 = checkedInDay2;
      }
      if (checkedInAt) {
        patch.checkedInAt = String(checkedInAt);
      }

      const updated = await patchKvItem(KV_DELEGATES_KEY, 'delegateId', delegateId.trim(), patch);
      let receiptEmailSent = false;
      if (updated && utrVerified === true) {
        receiptEmailSent = await sendPaymentReceiptEmail(updated);
      }
      res.status(200).json({
        success: true,
        cloudSynced: hasKvConfig(),
        delegate: updated,
        receiptEmailSent,
      });
      return;
    }

    if (req.method === 'DELETE') {
      const delegateId = String(req.body?.delegateId || req.query?.delegateId || '').trim();
      if (!delegateId) {
        res.status(400).json({ success: false, message: 'delegateId is required.' });
        return;
      }
      const deleted = await deleteKvItem(KV_DELEGATES_KEY, 'delegateId', delegateId);
      await deleteKvKey(`etims2027:payment_proof:${delegateId}`);
      res.status(200).json({ success: true, cloudSynced: hasKvConfig(), deleted });
      return;
    }

    res.status(405).json({ success: false, message: 'Method Not Allowed' });
  } catch (err) {
    console.error('[admin api/delegates error]', err);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
