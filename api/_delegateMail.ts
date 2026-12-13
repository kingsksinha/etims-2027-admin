import { buildDelegateICardPdfBase64 } from './_icard.js';
import type { EmailLogEntry } from './_emailLogs.js';
import { sendAndLogEmail, type SendAndLogEmailResult } from './_mailer.js';
import { getKvObject } from './_utils.js';

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function amountWords(value:string):string {
  const text=String(value||'').replace(/₹|INR|Rs\.?|[\s,]/gi,'');
  if(!/^\d{1,9}(\.\d{1,2})?$/.test(text))return 'Amount unavailable';
  const small='Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen'.split(' ');
  const tens='- - Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety'.split(' ');
  function say(n:number):string {
    if(n<20)return small[n];
    for(const [unit,name] of [[10000000,'Crore'],[100000,'Lakh'],[1000,'Thousand'],[100,'Hundred']] as const){
      if(n>=unit)return say(Math.floor(n/unit))+' '+name+(n%unit?' '+say(n%unit):'');
    }
    return tens[Math.floor(n/10)]+(n%10?' '+small[n%10]:'');
  }
  const cents=Math.round(Number(text)*100);
  return say(Math.floor(cents/100))+' Rupees'+(cents%100?' and '+say(cents%100)+' Paise':'')+' Only';
}


export async function sendDelegateReceiptEmail(
  delegate: any,
  opts?: { retryLog?: EmailLogEntry; overrideEmail?: string }
): Promise<SendAndLogEmailResult> {
  const toEmail = String(opts?.overrideEmail || delegate?.email || '')
    .trim()
    .toLowerCase();
  const isVerified = Boolean(delegate?.utrVerified);
  const desk = /desk|cash/i.test(delegate.paymentMode);
  const verifiedAtDisplay = delegate.utrVerifiedAt || (isVerified ? 'Date unavailable' : 'Pending');
  const receiptNo = 'RCPT-' + String(delegate.delegateId).replace(/^ETIMS27-/, '');
  const heading = isVerified ? (desk ? 'Official Cash Receipt' : 'Official Finance Receipt') :
    desk ? 'Registration Acknowledgement' : 'Provisional Payment Acknowledgement';
  const subject = isVerified
    ? `Official Payment Receipt (${receiptNo}) & Pass Confirmed — ETIMS 2027`
    : `Delegate Pass Summary (${delegate?.delegateId}) — ETIMS 2027`;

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
          <tr>
            <td style="background-color:#7B1123;padding:24px 28px;border-bottom:4px solid #BF982E;">
              <div style="font-size:11px;letter-spacing:1.6px;text-transform:uppercase;color:#F3D993;font-weight:700;">
                ETIMS 2027 &bull; ${heading}
              </div>
              <h1 style="margin:6px 0 4px;font-size:22px;line-height:1.25;font-weight:800;color:#FFFFFF;">
                ${isVerified ? 'Payment Verified &amp; Receipt Issued' : delegate.rejectionReason ? 'Payment correction required' : 'Payment pending'}
              </h1>
              <div style="font-size:12px;color:#F5E6E8;line-height:1.4;">
                1st National Conference on Emerging Technologies, Innovation &amp; Multidisciplinary Studies &bull; NSIT, Bihta, Patna
              </div>
            </td>
          </tr>
          <tr>
            <td style="background-color:#FAF8F5;padding:12px 28px;border-bottom:1px solid #E7E0D6;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="font-size:12px;color:#57534E;">
                    <strong style="color:#1C1917;">${isVerified ? 'Receipt No.' : 'Pass ID'}</strong>
                    <span style="font-family:Consolas,Monaco,monospace;color:#7B1123;font-weight:700;">${escapeHtml(isVerified ? receiptNo : delegate.delegateId)}</span>
                  </td>
                  <td align="right">
                    <span style="display:inline-block;background-color:${isVerified ? '#DCFCE7' : '#FEF3C7'};color:${isVerified ? '#166534' : '#92400E'};border:1px solid ${isVerified ? '#86EFAC' : '#FCD34D'};border-radius:999px;padding:3px 10px;font-size:11px;font-weight:800;letter-spacing:0.4px;">
                      ${isVerified ? 'PAID &amp; VERIFIED' : 'PAYMENT NOT VERIFIED'}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px;">
              <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#1C1917;">
                Dear <strong>${escapeHtml(delegate?.fullName || 'Delegate')}</strong>,
              </p>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#44403C;">
                ${isVerified ? 'The Finance Desk has verified your payment. Retain this email as your official receipt.' :
                  delegate.rejectionReason ? 'Please use the OTP pass lookup on the registration page to submit corrected proof. ' + escapeHtml(delegate.rejectionReason) :
                  desk ? 'Please pay at the NSIT registration desk. This acknowledgement does not confirm payment.' :
                  'Finance verification is pending. This acknowledgement does not confirm payment.'}
              </p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FAF8F5;border:1.5px solid #BF982E;border-radius:12px;margin-bottom:20px;">
                <tr>
                  <td style="padding:16px 20px;" align="center">
                    <div style="font-size:10px;letter-spacing:1.4px;text-transform:uppercase;color:#78716C;font-weight:700;">
                      Delegate Pass ID
                    </div>
                    <div style="font-family:Consolas,Monaco,monospace;font-size:24px;font-weight:900;color:#7B1123;letter-spacing:0.8px;margin:4px 0 6px;">
                      ${escapeHtml(delegate?.delegateId)}
                    </div>
                    <div style="font-size:12px;color:#57534E;">
                      ${escapeHtml(delegate?.badge || delegate?.category)} &bull; ${escapeHtml(delegate?.presentationType || 'Delegate')}
                    </div>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #E7E0D6;border-radius:12px;overflow:hidden;margin-bottom:20px;">
                <tr>
                  <td colspan="2" style="background-color:#F5F1EA;padding:10px 16px;font-size:11px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#7B1123;border-bottom:1px solid #E7E0D6;">
                    Registration details
                  </td>
                </tr>
                <tr>
                  <td style="padding:10px 16px;font-size:13px;color:#78716C;border-bottom:1px solid #F0EAE1;width:40%;">Delegate Name</td>
                  <td style="padding:10px 16px;font-size:13px;color:#1C1917;font-weight:600;border-bottom:1px solid #F0EAE1;">${escapeHtml(delegate?.fullName)}</td>
                </tr>
                <tr>
                  <td style="padding:10px 16px;font-size:13px;color:#78716C;border-bottom:1px solid #F0EAE1;">Email Address</td>
                  <td style="padding:10px 16px;font-size:13px;color:#1C1917;border-bottom:1px solid #F0EAE1;">${escapeHtml(toEmail)}</td>
                </tr>
                ${
                  delegate?.phone
                    ? `<tr>
                  <td style="padding:10px 16px;font-size:13px;color:#78716C;border-bottom:1px solid #F0EAE1;">Phone</td>
                  <td style="padding:10px 16px;font-size:13px;color:#1C1917;border-bottom:1px solid #F0EAE1;">${escapeHtml(delegate.phone)}</td>
                </tr>`
                    : ''
                }
                <tr>
                  <td style="padding:10px 16px;font-size:13px;color:#78716C;border-bottom:1px solid #F0EAE1;">Institution</td>
                  <td style="padding:10px 16px;font-size:13px;color:#1C1917;border-bottom:1px solid #F0EAE1;">${escapeHtml(delegate?.institution)}</td>
                </tr>
                <tr>
                  <td style="padding:10px 16px;font-size:13px;color:#78716C;border-bottom:1px solid #F0EAE1;">Category</td>
                  <td style="padding:10px 16px;font-size:13px;color:#1C1917;border-bottom:1px solid #F0EAE1;">${escapeHtml(delegate?.category)} (${escapeHtml(delegate?.badge)})</td>
                </tr>
                <tr>
                  <td style="padding:10px 16px;font-size:13px;color:#78716C;border-bottom:1px solid #F0EAE1;">Payment Mode</td>
                  <td style="padding:10px 16px;font-size:13px;color:#1C1917;border-bottom:1px solid #F0EAE1;">${escapeHtml(delegate?.paymentMode)}</td>
                </tr>
                <tr>
                  <td style="padding:10px 16px;font-size:13px;color:#78716C;border-bottom:1px solid #F0EAE1;">UTR / Reference</td>
                  <td style="padding:10px 16px;font-size:13px;font-family:Consolas,Monaco,monospace;color:#1C1917;border-bottom:1px solid #F0EAE1;">${escapeHtml(delegate?.utrNumber || 'Desk')}</td>
                </tr>
                <tr>
                  <td style="padding:10px 16px;font-size:13px;color:#78716C;border-bottom:1px solid #E7E0D6;">Verification</td>
                  <td style="padding:10px 16px;font-size:13px;color:#1C1917;border-bottom:1px solid #E7E0D6;">${escapeHtml(verifiedAtDisplay)}</td>
                </tr>
                <tr style="background-color:#FAF8F5;">
                  <td style="padding:12px 16px;font-size:14px;font-weight:800;color:#1C1917;">${isVerified ? 'Total Amount Paid' : 'Registration Fee'}</td>
                  <td style="padding:12px 16px;font-size:16px;font-weight:900;color:#7B1123;">${escapeHtml(delegate?.feeAmount)}<br/><small>${amountWords(delegate.feeAmount)}</small></td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FFFDF8;border-left:4px solid #BF982E;border-radius:0 8px 8px 0;margin-bottom:20px;">
                <tr>
                  <td style="padding:12px 16px;font-size:13px;line-height:1.55;color:#44403C;">
                    <strong style="color:#7B1123;">Conference Check-In &amp; Next Steps:</strong><br />
                    &bull; ${
                      isVerified
                        ? 'Your personalized <strong>Official Delegate I-Card (PDF)</strong> with your photo &amp; QR code is attached to this email — make sure to bring a printed copy to the conference.'
                        : 'Once your payment is verified by the Finance Desk, your Official Delegate I-Card (PDF) will be emailed to you automatically.'
                    }<br />
                    &bull; Present your Pass ID (<strong>${escapeHtml(delegate?.delegateId)}</strong>) at the NSIT Registration Desk on <strong>23–24 July 2027</strong>.<br />
                    &bull; Submitting a research paper? Use this same Delegate Pass ID on the submission portal.<br />
                    &bull; Venue: Netaji Subhas Institute of Technology (NSIT), Amhara, Bihta, Patna, Bihar.
                  </td>
                </tr>
              </table>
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
          <tr>
            <td style="background-color:#FAF8F5;border-top:1px solid #E7E0D6;padding:16px 28px;font-size:12px;line-height:1.5;color:#57534E;text-align:center;">
              <strong>Organizing Secretariat:</strong> Dr. Atif Hussain &bull;
              <a href="mailto:etims2027@nsiterp.in" style="color:#7B1123;text-decoration:none;">etims2027@nsiterp.in</a> &bull;
              +91 83402 58426<br />
              <span style="font-size:11px;color:#78716C;">Issued by the ETIMS 2027 Finance Desk.</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const attachments: Array<{ name: string; contentBase64: string }> = [];
  if (isVerified) {
    const normalizedId = String(delegate?.delegateId || '').trim();
    const photoDoc = await getKvObject(`etims2027:delegate_photo:${normalizedId}`).catch(() => null);
    const photoUrl = delegate?.photoDataUrl || photoDoc?.photoDataUrl || null;
    const pdfBase64 = await buildDelegateICardPdfBase64(delegate, photoUrl);
    attachments.push({
      name: `ETIMS2027_ICard_${normalizedId.replace(/[^A-Z0-9-]/gi, '') || 'Pass'}.pdf`,
      contentBase64: pdfBase64,
    });
  }

  return sendAndLogEmail({
    to: toEmail,
    subject,
    html,
    template: isVerified ? 'VERIFIED_PASS' : 'GENERAL',
    passId: String(delegate?.delegateId || '').trim() || undefined,
    attachments,
    retryLog: opts?.retryLog,
  });
}
