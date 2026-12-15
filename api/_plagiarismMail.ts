import type { EmailLogEntry } from './_emailLogs.js';
import { sendAndLogEmail, type SendAndLogEmailResult } from './_mailer.js';

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const stageMessage: Record<string, string> = {
  Submitted: 'Your paper is back at the submission stage. You can follow its progress in My ETIMS.',
  'Plagiarism Check': 'Your paper is at the similarity screening stage. This update does not indicate a screening result.',
  'Under Review': 'Your paper is under review. We will email you when its status changes.',
  Accepted: 'Congratulations! Your paper has been accepted for ETIMS 2027. Please check My ETIMS for updates.',
};

export async function sendReviewStageEmail(submission: any, retryLog?: EmailLogEntry) {
  const stage = submission.reviewStatus || 'Submitted';
  const id = String(submission.trackingId);
  const subject = `ETIMS 2027 | ${stage} | ${id}`;
  if (!Object.hasOwn(stageMessage, stage) || (retryLog && retryLog.subject !== subject)) {
    return { ok: false, error: 'The manuscript stage has changed. Refresh before retrying.' };
  }
  const html = `<div style="background:#faf8f5;padding:24px 12px;font:16px/1.6 Arial,sans-serif;color:#36272a">
    <div style="max-width:560px;margin:auto;background:white;border:1px solid #eadfce">
      <div style="background:#5c1324;color:#ffe1a0;padding:18px 24px;font-weight:bold">ETIMS 2027 · Manuscript update</div>
      <div style="padding:24px">
        Dear ${escapeHtml(submission.authorName || 'Author')},
        <h2 style="color:#7b1123;margin:14px 0 6px">${escapeHtml(stage)}</h2>
        <p>${stageMessage[stage]}</p>
        <div style="padding:16px;background:#faf8f5;border-left:3px solid #bf982e">
          <strong>${escapeHtml(submission.paperTitle)}</strong><br>
          ${escapeHtml(submission.trackTitle)}<br>Tracking ID &nbsp; ${escapeHtml(id)}
        </div>
        <p><a href="https://etims--2027.vercel.app/dashboard" style="display:inline-block;background:#7b1123;color:white;padding:10px 18px;border-radius:6px;text-decoration:none">Open My ETIMS</a></p>
        ETIMS 2027 Secretariat<br>Netaji Subhas Institute of Technology, Bihta, Patna
      </div>
    </div>
  </div>`;
  return sendAndLogEmail({ to: submission.email, subject, html, template: 'MANUSCRIPT_STATUS', passId: id, retryLog });
}

export async function sendPlagiarismResultEmail(
  submission: any,
  similarityScore: number,
  retryLog?: EmailLogEntry
): Promise<SendAndLogEmailResult> {
  const toEmail = String(submission?.email || '').trim().toLowerCase();
  const trackingId = String(submission?.trackingId || '').trim();
  if (!toEmail || !toEmail.includes('@') || !trackingId) {
    return { ok: false, error: 'Missing author email or tracking ID' };
  }

  const passed = similarityScore <= 15;
  const authorName = String(submission?.authorName || 'Author');
  const paperTitle = String(submission?.paperTitle || 'Submitted Manuscript');
  const trackTitle = String(submission?.trackTitle || 'ETIMS 2027 Track');
  const currentStage = String(submission?.reviewStatus || (passed ? 'Under Review' : 'Plagiarism Check'));
  const checkedAt = String(
    submission?.plagiarismCheckedAt ||
      new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
  );

  const subject = passed
    ? `Plagiarism Screening Passed (${similarityScore}%) — ${trackingId} | ETIMS 2027`
    : `Plagiarism Screening Alert (${similarityScore}% — Revision Required) — ${trackingId} | ETIMS 2027`;

  if (retryLog && retryLog.subject !== subject) return { ok: false, error: 'The similarity result has changed.' };
  const statusBg = passed ? '#ECFDF5' : '#FEF2F2';
  const statusBorder = passed ? '#A7F3D0' : '#FECACA';
  const statusColor = passed ? '#065F46' : '#991B1B';
  const statusLabel = passed
    ? `PASSED &bull; ${similarityScore}% SIMILARITY (&le; 15% LIMIT)`
    : `HIGH SIMILARITY &bull; ${similarityScore}% (&gt; 15% LIMIT)`;

  const summaryText = passed
    ? 'Your manuscript has successfully cleared the ETIMS 2027 institutional plagiarism and similarity screening within the 15% tolerance threshold and has been queued for double-blind peer evaluation.'
    : 'Your manuscript recorded a similarity index above the mandatory 15% ETIMS 2027 conference threshold. Please reduce overlapping content, re-check citations, and contact the Secretariat with your revised blind manuscript quoting your Tracking ID.';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#FAF8F5;font-family:'Segoe UI',Arial,sans-serif;color:#1C1917;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FAF8F5;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background-color:#FFFFFF;border:1px solid #E7E0D6;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background:linear-gradient(135deg,#5C1324,#7B1123);padding:24px 28px;border-bottom:3px solid #BF982E;">
              <div style="font-size:11px;letter-spacing:1.3px;text-transform:uppercase;color:#F3D993;font-weight:700;">
                ETIMS 2027 &bull; Technical Program Committee
              </div>
              <h1 style="margin:6px 0 0;font-size:21px;line-height:1.25;color:#FFFFFF;font-family:Georgia,serif;">
                Plagiarism &amp; Similarity Screening Result
              </h1>
              <p style="margin:6px 0 0;font-size:12px;color:#F5EFE6;">
                23–24 July 2027 &bull; NSIT, Amhara, Bihta, Patna
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px;">
              <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">
                Dear <strong>${escapeHtml(authorName)}</strong>,
              </p>
              <p style="margin:0 0 18px;font-size:13.5px;line-height:1.6;color:#57534E;">
                ${summaryText}
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FAF8F5;border:1px solid #E7E0D6;border-radius:12px;margin-bottom:18px;">
                <tr>
                  <td style="padding:14px 18px;">
                    <div style="font-size:10px;letter-spacing:1px;text-transform:uppercase;color:#7B1123;font-weight:700;">
                      Manuscript Tracking ID
                    </div>
                    <div style="font-family:Consolas,monospace;font-size:19px;font-weight:900;color:#1C1917;margin:3px 0 8px;">
                      ${escapeHtml(trackingId)}
                    </div>
                    <span style="display:inline-block;padding:4px 11px;border-radius:999px;font-size:11px;font-weight:700;background-color:${statusBg};color:${statusColor};border:1px solid ${statusBorder};">
                      ${statusLabel}
                    </span>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:13px;margin-bottom:20px;">
                <tr>
                  <td style="padding:8px 0;border-bottom:1px solid #E7E0D6;color:#57534E;width:155px;">Manuscript Title</td>
                  <td style="padding:8px 0;border-bottom:1px solid #E7E0D6;font-weight:600;">${escapeHtml(paperTitle)}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;border-bottom:1px solid #E7E0D6;color:#57534E;">Target Track</td>
                  <td style="padding:8px 0;border-bottom:1px solid #E7E0D6;font-weight:600;">${escapeHtml(trackTitle)}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;border-bottom:1px solid #E7E0D6;color:#57534E;">Similarity Index</td>
                  <td style="padding:8px 0;border-bottom:1px solid #E7E0D6;font-weight:700;color:${statusColor};">${similarityScore}%</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;border-bottom:1px solid #E7E0D6;color:#57534E;">Current Stage</td>
                  <td style="padding:8px 0;border-bottom:1px solid #E7E0D6;font-weight:600;">${escapeHtml(currentStage)}</td>
                </tr>
                <tr>
                  <td style="padding:8px 0;color:#57534E;">Screened At</td>
                  <td style="padding:8px 0;font-weight:600;">${escapeHtml(checkedAt)} (IST)</td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center" style="padding:4px 0 8px;">
                    <a href="https://etims--2027.vercel.app/submission" style="display:inline-block;background-color:#7B1123;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:700;padding:11px 22px;border-radius:10px;">
                      Track Manuscript Status
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background-color:#FAF8F5;border-top:1px solid #E7E0D6;padding:14px 28px;font-size:12px;color:#57534E;text-align:center;">
              <strong>ETIMS 2027 Secretariat:</strong> Dr. Atif Hussain &bull;
              <a href="mailto:etims2027@nsiterp.in" style="color:#7B1123;text-decoration:none;">etims2027@nsiterp.in</a> &bull;
              +91 83402 58426
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return sendAndLogEmail({
    to: toEmail,
    subject,
    html,
    template: 'MANUSCRIPT_STATUS',
    passId: trackingId,
    retryLog,
  });
}
