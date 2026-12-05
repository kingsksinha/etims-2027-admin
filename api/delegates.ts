import {
  deleteKvItem,
  deleteKvKey,
  getKvObject,
  getSession,
  hasKvConfig,
  KV_DELEGATES_KEY,
  listKvArray,
  patchKvItem,
  setAdminCors,
} from './_utils.js';
import { buildDelegateICardPdfBase64 } from './_icard.js';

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

    const isVerified = Boolean(delegate.utrVerified);
    const verifiedAtDisplay =
      delegate.utrVerifiedAt ||
      (isVerified
        ? new Date().toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata',
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'Pending Finance Verification');
    const receiptNo = `RCPT-${String(delegate.delegateId || 'ETIMS27').replace(/[^A-Z0-9-]/gi, '')}`;
    const subject = isVerified
      ? `Official Payment Receipt (${receiptNo}) & Pass Confirmed — ETIMS 2027`
      : `Delegate Pass Summary (${delegate.delegateId}) — ETIMS 2027`;
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:24px 12px;background-color:#F5F1EA;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1C1917;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background-color:#FFFFFF;border:1px solid #E7E0D6;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(28,25,23,0.06);">
          <!-- Header -->
          <tr>
            <td style="background-color:#7B1123;padding:24px 28px;border-bottom:4px solid #BF982E;">
              <div style="font-size:11px;letter-spacing:1.6px;text-transform:uppercase;color:#F3D993;font-weight:700;">
                ETIMS 2027 &bull; Official Finance Receipt
              </div>
              <h1 style="margin:6px 0 4px;font-size:22px;line-height:1.25;font-weight:800;color:#FFFFFF;">
                Payment Verified &amp; Receipt Issued
              </h1>
              <div style="font-size:12px;color:#F5E6E8;line-height:1.4;">
                1st National Conference on Emerging Technologies, Innovation &amp; Multidisciplinary Studies &bull; NSIT, Bihta, Patna
              </div>
            </td>
          </tr>

          <!-- Receipt Meta Strip -->
          <tr>
            <td style="background-color:#FAF8F5;padding:12px 28px;border-bottom:1px solid #E7E0D6;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="font-size:12px;color:#57534E;">
                    <strong style="color:#1C1917;">Receipt No:</strong>
                    <span style="font-family:Consolas,Monaco,monospace;color:#7B1123;font-weight:700;">${escapeHtml(receiptNo)}</span>
                  </td>
                  <td align="right">
                    <span style="display:inline-block;background-color:${isVerified ? '#DCFCE7' : '#FEF3C7'};color:${isVerified ? '#166534' : '#92400E'};border:1px solid ${isVerified ? '#86EFAC' : '#FCD34D'};border-radius:999px;padding:3px 10px;font-size:11px;font-weight:800;letter-spacing:0.4px;">
                      ${isVerified ? 'PAID &amp; VERIFIED' : 'PROVISIONAL &bull; PENDING UTR'}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:24px 28px;">
              <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#1C1917;">
                Dear <strong>${escapeHtml(delegate.fullName || 'Delegate')}</strong>,
              </p>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#44403C;">
                Thank you for registering for <strong>ETIMS 2027</strong>. Your registration fee payment has been verified by the Finance Desk, and your delegate pass is now confirmed. Please retain this email as your official payment receipt.
              </p>

              <!-- Pass Highlight Box -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FAF8F5;border:1.5px solid #BF982E;border-radius:12px;margin-bottom:20px;">
                <tr>
                  <td style="padding:16px 20px;" align="center">
                    <div style="font-size:10px;letter-spacing:1.4px;text-transform:uppercase;color:#78716C;font-weight:700;">
                      Confirmed Delegate Pass ID
                    </div>
                    <div style="font-family:Consolas,Monaco,monospace;font-size:24px;font-weight:900;color:#7B1123;letter-spacing:0.8px;margin:4px 0 6px;">
                      ${escapeHtml(delegate.delegateId)}
                    </div>
                    <div style="font-size:12px;color:#57534E;">
                      ${escapeHtml(delegate.badge || delegate.category)} &bull; ${escapeHtml(delegate.presentationType || 'Delegate')}
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Itemized Receipt Table -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #E7E0D6;border-radius:12px;overflow:hidden;margin-bottom:20px;">
                <tr>
                  <td colspan="2" style="background-color:#F5F1EA;padding:10px 16px;font-size:11px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#7B1123;border-bottom:1px solid #E7E0D6;">
                    Receipt Breakdown
                  </td>
                </tr>
                <tr>
                  <td style="padding:10px 16px;font-size:13px;color:#78716C;border-bottom:1px solid #F0EAE1;width:40%;">Delegate Name</td>
                  <td style="padding:10px 16px;font-size:13px;color:#1C1917;font-weight:600;border-bottom:1px solid #F0EAE1;">${escapeHtml(delegate.fullName)}</td>
                </tr>
                <tr>
                  <td style="padding:10px 16px;font-size:13px;color:#78716C;border-bottom:1px solid #F0EAE1;">Email Address</td>
                  <td style="padding:10px 16px;font-size:13px;color:#1C1917;border-bottom:1px solid #F0EAE1;">${escapeHtml(toEmail)}</td>
                </tr>
                ${
                  delegate.phone
                    ? `<tr>
                  <td style="padding:10px 16px;font-size:13px;color:#78716C;border-bottom:1px solid #F0EAE1;">Phone</td>
                  <td style="padding:10px 16px;font-size:13px;color:#1C1917;border-bottom:1px solid #F0EAE1;">${escapeHtml(delegate.phone)}</td>
                </tr>`
                    : ''
                }
                <tr>
                  <td style="padding:10px 16px;font-size:13px;color:#78716C;border-bottom:1px solid #F0EAE1;">Institution</td>
                  <td style="padding:10px 16px;font-size:13px;color:#1C1917;border-bottom:1px solid #F0EAE1;">${escapeHtml(delegate.institution)}</td>
                </tr>
                <tr>
                  <td style="padding:10px 16px;font-size:13px;color:#78716C;border-bottom:1px solid #F0EAE1;">Category</td>
                  <td style="padding:10px 16px;font-size:13px;color:#1C1917;border-bottom:1px solid #F0EAE1;">${escapeHtml(delegate.category)} (${escapeHtml(delegate.badge)})</td>
                </tr>
                <tr>
                  <td style="padding:10px 16px;font-size:13px;color:#78716C;border-bottom:1px solid #F0EAE1;">Payment Mode</td>
                  <td style="padding:10px 16px;font-size:13px;color:#1C1917;border-bottom:1px solid #F0EAE1;">${escapeHtml(delegate.paymentMode)}</td>
                </tr>
                <tr>
                  <td style="padding:10px 16px;font-size:13px;color:#78716C;border-bottom:1px solid #F0EAE1;">UTR / Reference</td>
                  <td style="padding:10px 16px;font-size:13px;font-family:Consolas,Monaco,monospace;color:#1C1917;border-bottom:1px solid #F0EAE1;">${escapeHtml(delegate.utrNumber || 'Desk')}</td>
                </tr>
                <tr>
                  <td style="padding:10px 16px;font-size:13px;color:#78716C;border-bottom:1px solid #E7E0D6;">Verified At</td>
                  <td style="padding:10px 16px;font-size:13px;color:#1C1917;border-bottom:1px solid #E7E0D6;">${escapeHtml(verifiedAtDisplay)}</td>
                </tr>
                <tr style="background-color:#FAF8F5;">
                  <td style="padding:12px 16px;font-size:14px;font-weight:800;color:#1C1917;">Total Amount Paid</td>
                  <td style="padding:12px 16px;font-size:16px;font-weight:900;color:#7B1123;">${escapeHtml(delegate.feeAmount)}</td>
                </tr>
              </table>

              <!-- Next Steps -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FFFDF8;border-left:4px solid #BF982E;border-radius:0 8px 8px 0;margin-bottom:20px;">
                <tr>
                  <td style="padding:12px 16px;font-size:13px;line-height:1.55;color:#44403C;">
                    <strong style="color:#7B1123;">Conference Check-In &amp; Next Steps:</strong><br />
                    &bull; ${
                      isVerified
                        ? 'Your personalized <strong>Official Delegate I-Card (PDF)</strong> with your photo &amp; QR code is attached to this email — make sure to bring a printed copy to the conference.'
                        : 'Once your UTR is verified by the Finance Desk, your Official Delegate I-Card (PDF) will be emailed to you automatically.'
                    }<br />
                    &bull; Present your Pass ID (<strong>${escapeHtml(delegate.delegateId)}</strong>) at the NSIT Registration Desk on <strong>23–24 July 2027</strong>.<br />
                    &bull; Submitting a research paper? Use this same Delegate Pass ID on the submission portal.<br />
                    &bull; Venue: Netaji Subhas Institute of Technology (NSIT), Amhara, Bihta, Patna, Bihar.
                  </td>
                </tr>
              </table>

              <!-- CTA Button -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" style="padding-top:4px;">
                    <a href="https://etims--2027.vercel.app/registration" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#7B1123;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:700;padding:12px 24px;border-radius:10px;border:1px solid #BF982E;">
                      Open ETIMS 2027 Portal
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#FAF8F5;border-top:1px solid #E7E0D6;padding:16px 28px;font-size:12px;line-height:1.5;color:#57534E;text-align:center;">
              <strong>Organizing Secretariat:</strong> Dr. Atif Hussain &bull;
              <a href="mailto:etims2027@nsiterp.in" style="color:#7B1123;text-decoration:none;">etims2027@nsiterp.in</a> &bull;
              +91 83402 58426<br />
              <span style="font-size:11px;color:#78716C;">This is an automated official receipt generated by the ETIMS 2027 Finance Desk.</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    let icardAttachmentName = '';
    let icardAttachmentBase64 = '';
    if (isVerified) {
      const normalizedId = String(delegate.delegateId || '').trim();
      const photoDoc = await getKvObject(
        `etims2027:delegate_photo:${normalizedId}`
      ).catch(() => null);
      const photoUrl = delegate.photoDataUrl || photoDoc?.photoDataUrl || null;
      console.log('[delegates] icard photo lookup', {
        delegateId: normalizedId,
        hasInlinePhoto: !!delegate.photoDataUrl,
        hasKvPhoto: !!photoDoc?.photoDataUrl,
        mime: (photoUrl || '').slice(0, 30),
        bytes: (photoUrl || '').length,
      });
      icardAttachmentName = `ETIMS2027_ICard_${normalizedId.replace(/[^A-Z0-9-]/gi, '') || 'Pass'}.pdf`;
      icardAttachmentBase64 = await buildDelegateICardPdfBase64(delegate, photoUrl);
    }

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
          ...(icardAttachmentBase64
            ? { attachment: [{ name: icardAttachmentName, content: icardAttachmentBase64 }] }
            : {}),
        }),
        signal,
      });
      return mailRes.ok;
    }

    const fromEmail = process.env.OTP_FROM_EMAIL?.trim() || 'ETIMS 2027 <noreply@nsiterp.in>';
    const mailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject,
        html,
        ...(icardAttachmentBase64
          ? { attachments: [{ filename: icardAttachmentName, content: icardAttachmentBase64 }] }
          : {}),
      }),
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
      const enriched = delegates.map((d: any) => {
        const inline = String(d?.photoDataUrl || '').trim();
        const unsupported = Boolean(d?.photoUnsupported) || /^data:image\/webp/i.test(inline);
        return unsupported ? { ...d, photoUnsupported: true } : d;
      });
      res.status(200).json({ success: true, cloudSynced: hasKvConfig(), delegates: enriched });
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

    if (req.method === 'POST') {
      const { action, delegateId } = req.body || {};
      if (action === 'audit_photos') {
        const allDelegates = await listKvArray(KV_DELEGATES_KEY);
        const flaggedIds: string[] = [];
        let scannedCount = 0;
        for (const d of allDelegates) {
          if (!d?.hasPhoto && !d?.photoDataUrl) continue;
          scannedCount += 1;
          const id = String(d.delegateId || '').trim();
          const photoDoc = await getKvObject(`etims2027:delegate_photo:${id}`).catch(() => null);
          const photoUrl = String(d.photoDataUrl || photoDoc?.photoDataUrl || '').trim();
          const isValid = /^data:image\/(jpeg|jpg|png);base64,[A-Za-z0-9+/=\s]+$/i.test(photoUrl);
          if (!isValid) {
            flaggedIds.push(id);
            await patchKvItem(KV_DELEGATES_KEY, 'delegateId', id, { photoUnsupported: true });
          } else if (d.photoUnsupported) {
            await patchKvItem(KV_DELEGATES_KEY, 'delegateId', id, { photoUnsupported: false });
          }
        }
        res.status(200).json({
          success: true,
          scannedCount,
          flaggedCount: flaggedIds.length,
          flaggedIds,
        });
        return;
      }

      if (action !== 'email_pass' || !delegateId || typeof delegateId !== 'string') {
        res.status(400).json({ success: false, message: 'Valid action (email_pass) and delegateId are required.' });
        return;
      }
      const allDelegates = await listKvArray(KV_DELEGATES_KEY);
      const target = allDelegates.find(
        (d: any) => String(d?.delegateId || '').trim() === delegateId.trim()
      );
      if (!target) {
        res.status(404).json({ success: false, message: 'Delegate not found.' });
        return;
      }
      const sent = await sendPaymentReceiptEmail(target);
      res.status(sent ? 200 : 502).json({
        success: sent,
        message: sent
          ? `Official pass & receipt emailed to ${target.email}`
          : 'Email delivery failed. Check BREVO_API_KEY / sender configuration.',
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
      await deleteKvKey(`etims2027:delegate_photo:${delegateId}`);
      res.status(200).json({ success: true, cloudSynced: hasKvConfig(), deleted });
      return;
    }

    res.status(405).json({ success: false, message: 'Method Not Allowed' });
  } catch (err) {
    console.error('[admin api/delegates error]', err);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
