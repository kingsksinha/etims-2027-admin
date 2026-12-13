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
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const logoSrc = `${origin}/assets/etims-logo.png`;
  const qrSvg = buildVerificationQrSvg(
    `https://etims--2027.vercel.app/verify?id=${encodeURIComponent(record.delegateId)}`
  );
  const photoHtml = record.photoDataUrl
    ? `<img src="${escapeHtml(record.photoDataUrl)}" alt="Delegate Photo" class="photo-img" />`
    : `<div class="photo-fallback">${escapeHtml(record.fullName.charAt(0).toUpperCase() || 'D')}</div>`;

  const statusText = record.utrVerified
    ? isDesk
      ? 'CASH / DESK PAID'
      : 'VERIFIED PASS'
    : isDesk
    ? 'CASH PAYMENT PENDING'
    : 'PROVISIONAL PASS';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Delegate I-Card — ${escapeHtml(record.delegateId)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }
    body {
      font-family: "Segoe UI", Inter, sans-serif;
      background: #FFFFFF;
      color: #1C1917;
      padding: 20px;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .sheet-hdr {
      font-family: Consolas, monospace;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.14em;
      color: #5C1324;
      text-transform: uppercase;
      margin-bottom: 18px;
      text-align: center;
    }
    .cut-wrap {
      position: relative;
      padding: 16px;
      border: 1.5px dashed #78716C;
    }
    .cut-label {
      position: absolute;
      top: -9px;
      left: 12px;
      background: #FFFFFF;
      padding: 0 6px;
      font-family: Consolas, monospace;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.08em;
      color: #57534E;
      text-transform: uppercase;
    }
    .icard {
      width: 390px;
      background: #FAF7F0;
      border: 2.5px solid #BF982E;
      border-radius: 22px;
      overflow: hidden;
      position: relative;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.1);
    }
    .hdr {
      position: relative;
      background: linear-gradient(135deg, #5C1324 0%, #7B1123 100%);
      color: #FFFFFF;
      padding: 24px 22px 18px;
      overflow: hidden;
    }
    .lanyard-slot {
      width: 58px;
      height: 11px;
      background: #FFFFFF;
      border: 1.5px solid #BF982E;
      border-radius: 999px;
      margin: -10px auto 14px;
    }
    .hdr-lines {
      position: absolute;
      top: 0;
      right: 12px;
      width: 110px;
      height: 110px;
      pointer-events: none;
    }
    .hdr-row {
      display: flex;
      align-items: center;
      gap: 14px;
      position: relative;
      z-index: 1;
    }
    .logo-box {
      width: 56px;
      height: 56px;
      border-radius: 12px;
      background: #FFFFFF;
      padding: 4px;
      border: 1.5px solid #BF982E;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .logo-box img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      border-radius: 8px;
    }
    .hdr-meta small {
      display: block;
      font-family: Consolas, monospace;
      font-size: 9.5px;
      letter-spacing: 0.1em;
      color: #F3D993;
      font-weight: 700;
      text-transform: uppercase;
    }
    .hdr-meta h1 {
      font-family: Georgia, serif;
      font-size: 24px;
      font-weight: 900;
      letter-spacing: 0.02em;
      line-height: 1.1;
      margin-top: 2px;
    }
    .hdr-meta p {
      font-size: 11px;
      color: rgba(255, 255, 255, 0.9);
      margin-top: 3px;
    }
    .gold-strip {
      background: linear-gradient(90deg, #D5B159 0%, #E7CA7E 50%, #D5B159 100%);
      color: #3E0B17;
      text-align: center;
      padding: 7px 12px;
      font-family: Consolas, monospace;
      font-size: 10.5px;
      font-weight: 800;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      border-top: 1px solid #BF982E;
      border-bottom: 1.5px solid #BF982E;
    }
    .body {
      position: relative;
      padding: 22px 22px 18px;
      text-align: center;
    }
    .bg-arcs {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }
    .content {
      position: relative;
      z-index: 1;
    }
    .photo-frame {
      display: inline-block;
      padding: 3px;
      background: #FFFFFF;
      border: 2px solid #BF982E;
      border-radius: 14px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
    }
    .photo-img {
      width: 104px;
      height: 122px;
      border-radius: 10px;
      object-fit: cover;
      display: block;
    }
    .photo-fallback {
      width: 104px;
      height: 122px;
      border-radius: 10px;
      background: #FAF8F5;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: Georgia, serif;
      font-size: 36px;
      font-weight: 800;
      color: #7B1123;
    }
    .cat-pill {
      display: inline-block;
      margin-top: 14px;
      background: #5C1324;
      color: #F3D993;
      border: 1.5px solid #BF982E;
      padding: 5px 18px;
      border-radius: 999px;
      font-family: Consolas, monospace;
      font-size: 10.5px;
      font-weight: 800;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }
    .name {
      font-family: Georgia, serif;
      font-size: 24px;
      font-weight: 800;
      color: #1C1917;
      margin-top: 12px;
      line-height: 1.15;
    }
    .inst {
      font-size: 13px;
      color: #44403C;
      margin-top: 4px;
      font-weight: 500;
    }
    .role-pill {
      display: inline-block;
      margin-top: 8px;
      background: #FFFFFF;
      color: #7B1123;
      border: 1px solid #BF982E;
      padding: 4px 14px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
    }
    .pass-card {
      margin-top: 18px;
      background: #FFFFFF;
      border: 1.5px solid #D5B159;
      border-radius: 16px;
      padding: 12px 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      text-align: left;
    }
    .pass-left small {
      display: block;
      font-family: Consolas, monospace;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.08em;
      color: #78716C;
      text-transform: uppercase;
    }
    .pass-id {
      font-family: Consolas, monospace;
      font-size: 17px;
      font-weight: 900;
      color: #5C1324;
      letter-spacing: 0.04em;
      margin: 4px 0 8px;
    }
    .status-pill {
      display: inline-block;
      background: ${record.utrVerified ? '#15803D' : '#B45309'};
      color: #FFFFFF;
      padding: 4px 12px;
      border-radius: 999px;
      font-family: Consolas, monospace;
      font-size: 9.5px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .qr-wrap {
      padding: 4px;
      border: 1px solid #E7E0D6;
      border-radius: 10px;
      background: #FFFFFF;
      flex-shrink: 0;
    }
    .qr-wrap svg {
      width: 74px;
      height: 74px;
      display: block;
    }
    .ftr {
      background: #5C1324;
      color: #FFFFFF;
      text-align: center;
      padding: 10px 14px;
      font-size: 10.5px;
      font-weight: 500;
      border-top: 1.5px solid #BF982E;
    }
    @media print {
      body { padding: 0; background: #FFFFFF; }
      .icard { box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="sheet-hdr">ETIMS 2027 OFFICIAL DELEGATE CREDENTIAL &nbsp;&bull;&nbsp; PRINT ON A4 AT 100% SCALE</div>
  <div class="cut-wrap">
    <span class="cut-label">CUT ALONG DOTTED LINE</span>
    <div class="icard">
      <div class="hdr">
        <div class="lanyard-slot"></div>
        <svg class="hdr-lines" viewBox="0 0 110 110" fill="none">
          <line x1="15" y1="0" x2="110" y2="95" stroke="#BF982E" stroke-width="1.2" opacity="0.65" />
          <line x1="35" y1="0" x2="110" y2="75" stroke="#BF982E" stroke-width="1" opacity="0.45" />
        </svg>
        <div class="hdr-row">
          <div class="logo-box">
            <img src="${escapeHtml(logoSrc)}" alt="ETIMS 2027" />
          </div>
          <div class="hdr-meta">
            <small>1ST NATIONAL CONFERENCE</small>
            <h1>ETIMS 2027</h1>
            <p>NSIT Campus &bull; Bihta, Patna</p>
          </div>
        </div>
      </div>
      <div class="gold-strip">OFFICIAL DELEGATE I-CARD &nbsp;&bull;&nbsp; 23–24 JULY 2027</div>
      <div class="body">
        <svg class="bg-arcs" viewBox="0 0 390 420" preserveAspectRatio="none" fill="none">
          <path d="M-20 40 C65 130, 65 290, -20 380" stroke="#7B1123" stroke-width="1" opacity="0.35" />
          <path d="M-35 20 C50 120, 50 300, -35 400" stroke="#BF982E" stroke-width="1.2" opacity="0.45" />
          <path d="M410 40 C325 130, 325 290, 410 380" stroke="#7B1123" stroke-width="1" opacity="0.35" />
          <path d="M425 20 C340 120, 340 300, 425 400" stroke="#BF982E" stroke-width="1.2" opacity="0.45" />
        </svg>
        <div class="content">
          <div class="photo-frame">${photoHtml}</div>
          <div><span class="cat-pill">${escapeHtml(record.badge)}</span></div>
          <div class="name">${escapeHtml(record.fullName)}</div>
          <div class="inst">${escapeHtml(record.institution)}</div>
          <div><span class="role-pill">${escapeHtml(record.presentationType)}</span></div>
          <div class="pass-card">
            <div class="pass-left">
              <small>DELEGATE PASS ID</small>
              <div class="pass-id">${escapeHtml(record.delegateId)}</div>
              <span class="status-pill">${statusText}</span>
            </div>
            <div class="qr-wrap">${qrSvg}</div>
          </div>
        </div>
      </div>
      <div class="ftr">Make sure to bring a printed copy of this slip &amp; I-Card to the conference.</div>
    </div>
  </div>
</body>
</html>`;
  openOrDownloadPass(html, `${record.delegateId}_ID_Card.html`);
}
