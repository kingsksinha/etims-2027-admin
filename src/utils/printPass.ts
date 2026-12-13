import QRCode from 'qrcode';
import { CONVENOR } from './constants';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildVerificationQrSvg(payload: string): string {
  const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
  const { size, data } = qr.modules;
  const quiet = 2;
  const total = size + quiet * 2;
  const rects: string[] = [];

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (data[r * size + c]) {
        rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" fill="#1C1917" />`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="108" height="108" shape-rendering="crispEdges" role="img" aria-label="Scannable Verification QR Code"><rect width="${total}" height="${total}" fill="#FFFFFF" rx="1.5" />${rects.join('')}</svg>`;
}

function openOrDownloadPass(html: string, downloadFilename: string): void {
  const win = window.open('', '_blank', 'width=840,height=740');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
    }, 350);
    return;
  }

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = downloadFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function renderPassDocument(opts: {
  title: string;
  badge: string;
  refLabel: string;
  refId: string;
  qrPayload: string;
  status: string;
  rows: Array<[string, string]>;
  footerNote: string;
}): string {
  const rowsHtml = opts.rows
    .map(([label, val]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(val)}</td></tr>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(opts.title)} — ${escapeHtml(opts.refId)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: "Segoe UI", Inter, sans-serif; background: #FAF8F5; color: #1C1917; padding: 28px; }
    .card { max-width: 720px; margin: 0 auto; background: #fff; border: 2px solid #BF982E; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.08); }
    .hdr { background: linear-gradient(135deg, #5C1324, #7B1123); color: #fff; padding: 22px 26px; display: flex; justify-content: space-between; align-items: center; gap: 16px; border-bottom: 3px solid #BF982E; }
    .hdr small { display: block; font-size: 10.5px; letter-spacing: 0.08em; text-transform: uppercase; color: #F3D993; font-weight: 700; margin-bottom: 4px; }
    .hdr h1 { font-family: Georgia, serif; font-size: 20px; font-weight: 800; }
    .hdr p { font-size: 12px; opacity: 0.88; margin-top: 3px; }
    .pill { background: rgba(243,217,147,0.18); border: 1px solid #BF982E; color: #F3D993; padding: 5px 12px; border-radius: 999px; font-size: 11px; font-weight: 700; white-space: nowrap; }
    .body { padding: 24px 26px; }
    .ref-strip { display: flex; justify-content: space-between; align-items: center; gap: 16px; background: #FAF8F5; border: 1px solid #E7E0D6; border-radius: 12px; padding: 14px 18px; margin-bottom: 18px; }
    .ref-strip small { font-size: 10px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #7B1123; display: block; }
    .ref-id { font-family: Consolas, monospace; font-size: 21px; font-weight: 900; color: #1C1917; margin-top: 2px; }
    .status { display: inline-block; margin-top: 6px; font-size: 11px; font-weight: 700; background: #ECFDF5; color: #065F46; border: 1px solid #A7F3D0; padding: 2px 10px; border-radius: 999px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 18px; }
    th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid #E7E0D6; vertical-align: top; }
    th { width: 190px; color: #57534E; font-weight: 600; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; }
    td { color: #1C1917; font-weight: 600; }
    .ftr { background: #FAF8F5; border-top: 1px solid #E7E0D6; padding: 14px 26px; font-size: 11.5px; color: #57534E; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
    @page { size: A4; margin: 0; }
    @media print { body { background: #fff; padding: 12mm; } .card { box-shadow: none; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="hdr">
      <div>
        <small>ETIMS 2027 &bull; Netaji Subhas Institute of Technology (NSIT), Bihta</small>
        <h1>${escapeHtml(opts.title)}</h1>
        <p>23–24 July 2027 &bull; Physical Summit &bull; Amhara, Bihta, Patna, Bihar</p>
      </div>
      <span class="pill">${escapeHtml(opts.badge)}</span>
    </div>
    <div class="body">
      <div class="ref-strip">
        <div>
          <small>${escapeHtml(opts.refLabel)}</small>
          <div class="ref-id">${escapeHtml(opts.refId)}</div>
          <span class="status">${escapeHtml(opts.status)}</span>
        </div>
        <div style="text-align:center;">
          ${buildVerificationQrSvg(opts.qrPayload)}
          <div style="font-size:9px; color:#57534E; font-family:monospace; margin-top:2px;">SCAN TO VERIFY</div>
        </div>
      </div>
      <table>${rowsHtml}</table>
      <p style="font-size:12px; color:#57534E; line-height:1.5;">${escapeHtml(opts.footerNote)}</p>
    </div>
    <div class="ftr">
      <span>Convenor: ${escapeHtml(CONVENOR.name)} (${escapeHtml(CONVENOR.email)})</span>
      <span>Phone: ${escapeHtml(CONVENOR.phone)}</span>
    </div>
  </div>
</body>
</html>`;
}

export function printSubmissionPass(record: {
  trackingId: string;
  authorName: string;
  email: string;
  phone: string;
  institution: string;
  trackTitle: string;
  paperTitle: string;
  fileName: string;
  fileSize: string;
  submittedAt: string;
}): void {
  const html = renderPassDocument({
    title: 'Official Manuscript Submission Slip',
    badge: 'DOUBLE-BLIND REVIEW',
    refLabel: 'Manuscript Tracking ID',
    refId: record.trackingId,
    qrPayload: `ETIMS 2027 | ID: ${record.trackingId} | Track: ${record.trackTitle} | Author: ${record.authorName} | Title: ${record.paperTitle.slice(0, 120)} | NSIT Bihta`,
    status: 'SUBMITTED & QUEUED FOR TPC SCREENING',
    rows: [
      ['Manuscript Title', record.paperTitle],
      ['Target Track', record.trackTitle],
      ['Corresponding Author', record.authorName],
      ['Author Email', record.email],
      ['Phone / WhatsApp', record.phone],
      ['Affiliation', record.institution],
      ['Attached File', `${record.fileName} (${record.fileSize})`],
      ['Submitted Date', `${record.submittedAt} (IST)`],
    ],
    footerNote:
      'Quote your Manuscript Tracking ID in all correspondence with the Technical Program Committee.',
  });
  openOrDownloadPass(html, `${record.trackingId}_Submission_Pass.html`);
}

export function printDelegatePass(record: {
  delegateId: string;
  fullName: string;
  email: string;
  phone: string;
  institution: string;
  category: string;
  badge: string;
  feeAmount: string;
  presentationType: string;
  paymentMode: string;
  utrNumber?: string;
  utrVerified?: boolean;
  registeredAt: string;
}): void {
  const isDesk = Boolean(record.paymentMode?.toLowerCase().includes('desk'));
  const html = renderPassDocument({
    title: 'Official Delegate Conference Pass',
    badge: record.badge,
    refLabel: 'Delegate Pass ID',
    refId: record.delegateId,
    qrPayload: `https://etims--2027.vercel.app/verify?id=${encodeURIComponent(record.delegateId)}`,
    status: record.utrVerified
      ? isDesk
        ? 'CASH / DESK PAID & VERIFIED • CONFIRMED PASS'
        : 'UTR VERIFIED • CONFIRMED DELEGATE PASS'
      : isDesk
      ? 'PROVISIONAL SEAT • CASH / DESK PAYMENT PENDING'
      : 'PROVISIONAL SEAT CONFIRMED',
    rows: [
      ['Delegate Name', record.fullName],
      ['Institution / Org', record.institution],
      ['Category Tier', `${record.category} (${record.badge})`],
      ['Registration Tariff', `${record.feeAmount} (INR)`],
      ['Participation Role', record.presentationType],
      ['Payment Mode', isDesk ? 'Cash / Pay at NSIT Registration Desk' : record.paymentMode],
      ['Email', record.email],
      ['Contact Phone', record.phone || 'Not Provided'],
      ...(record.utrNumber ? [['UTR / Transaction Ref', record.utrNumber] as [string, string]] : []),
      ['Issued Timestamp', record.registeredAt],
    ],
    footerNote:
      'Present this pass (printed or digital) at the NSIT Registration Desk on 23–24 July 2027 to collect your ETIMS 2027 conference kit, badge, and lunch vouchers.',
  });
  openOrDownloadPass(html, `${record.delegateId}_Delegate_Pass.html`);
}

export function printDelegateIdCard(record: {
  delegateId: string;
  fullName: string;
  institution: string;
  category: string;
  badge: string;
  presentationType: string;
  paymentMode: string;
  utrVerified?: boolean;
  photoDataUrl?: string;
}): void {
  const isDesk = Boolean(record.paymentMode?.toLowerCase().includes('desk'));
  const qrSvg = buildVerificationQrSvg(
    `https://etims--2027.vercel.app/verify?id=${encodeURIComponent(record.delegateId)}`
  );
  const photoHtml = record.photoDataUrl
    ? `<img src="${escapeHtml(record.photoDataUrl)}" alt="Delegate Photo" style="width:84px;height:84px;border-radius:14px;object-fit:cover;border:2px solid #BF982E;" />`
    : `<div style="width:84px;height:84px;border-radius:14px;background:#FAF8F5;border:2px solid #BF982E;display:flex;align-items:center;justify-content:center;font-family:Georgia,serif;font-size:28px;font-weight:800;color:#7B1123;">${escapeHtml(record.fullName.charAt(0).toUpperCase() || 'D')}</div>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Delegate I-Card — ${escapeHtml(record.delegateId)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: "Segoe UI", Inter, sans-serif; background: #FAF8F5; color: #1C1917; padding: 28px; display: flex; justify-content: center; }
    .icard { width: 340px; background: #fff; border: 2px solid #BF982E; border-radius: 20px; overflow: hidden; box-shadow: 0 12px 32px rgba(0,0,0,0.1); }
    .hdr { background: linear-gradient(135deg, #5C1324, #7B1123); color: #fff; padding: 16px 18px; text-align: center; border-bottom: 3px solid #BF982E; }
    .hdr small { display: block; font-size: 9.5px; letter-spacing: 0.1em; text-transform: uppercase; color: #F3D993; font-weight: 700; }
    .hdr h1 { font-family: Georgia, serif; font-size: 18px; font-weight: 800; margin-top: 2px; }
    .hdr p { font-size: 10.5px; opacity: 0.88; margin-top: 2px; }
    .body { padding: 18px; text-align: center; }
    .photo-wrap { display: flex; justify-content: center; margin-bottom: 12px; }
    .name { font-family: Georgia, serif; font-size: 18px; font-weight: 800; color: #1C1917; }
    .inst { font-size: 12px; color: #57534E; margin-top: 3px; }
    .badge { display: inline-block; margin-top: 10px; background: #7B1123; color: #F3D993; padding: 4px 12px; border-radius: 999px; font-size: 10.5px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; }
    .pay-pill { display: inline-block; margin-top: 8px; background: ${record.utrVerified ? '#ECFDF5' : '#FFFBEB'}; color: ${record.utrVerified ? '#065F46' : '#92400E'}; border: 1px solid ${record.utrVerified ? '#A7F3D0' : '#FCD34D'}; padding: 3px 10px; border-radius: 999px; font-size: 10px; font-weight: 700; }
    .qr-box { margin: 14px auto 8px; padding: 10px; background: #FAF8F5; border: 1px solid #E7E0D6; border-radius: 12px; display: inline-block; }
    .id { font-family: Consolas, monospace; font-size: 14px; font-weight: 900; color: #7B1123; letter-spacing: 0.06em; }
    .ftr { background: #FAF8F5; border-top: 1px solid #E7E0D6; padding: 10px 14px; font-size: 10px; color: #57534E; text-align: center; }
    @media print { body { background: #fff; padding: 0; } .icard { box-shadow: none; } }
  </style>
</head>
<body>
  <div class="icard">
    <div class="hdr">
      <small>ETIMS 2027 • 23–24 July 2027</small>
      <h1>OFFICIAL DELEGATE I-CARD</h1>
      <p>NSIT Campus, Amhara, Bihta, Patna</p>
    </div>
    <div class="body">
      <div class="photo-wrap">${photoHtml}</div>
      <div class="name">${escapeHtml(record.fullName)}</div>
      <div class="inst">${escapeHtml(record.institution)}</div>
      <div><span class="badge">${escapeHtml(record.badge)}</span></div>
      <div><span class="pay-pill">${isDesk ? (record.utrVerified ? 'CASH / DESK PAID' : 'CASH PAYMENT PENDING') : 'VERIFIED DELEGATE'}</span></div>
      <div class="qr-box">${qrSvg}</div>
      <div class="id">${escapeHtml(record.delegateId)}</div>
    </div>
    <div class="ftr">${escapeHtml(record.presentationType)}</div>
  </div>
</body>
</html>`;
  openOrDownloadPass(html, `${record.delegateId}_ID_Card.html`);
}
