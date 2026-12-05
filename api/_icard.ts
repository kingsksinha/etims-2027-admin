import QRCode from 'qrcode';

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildQrSvg(payload: string): string {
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
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="64" height="64" shape-rendering="crispEdges" role="img" aria-label="Delegate Verification QR Code"><rect width="${total}" height="${total}" fill="#FFFFFF" />${rects.join('')}</svg>`;
}

export function buildDelegateICardHtml(delegate: any, photoDataUrl?: string | null): string {
  const delegateId = String(delegate?.delegateId || 'ETIMS27').trim();
  const fullName = String(delegate?.fullName || 'Delegate').trim();
  const institution = String(delegate?.institution || 'NSIT Bihta').trim();
  const role = String(delegate?.presentationType || 'Conference Delegate').trim();
  const badge = String(delegate?.badge || delegate?.category || 'Delegate').trim();
  const qrPayload = `ETIMS 2027 | PASS: ${delegateId} | Name: ${fullName} | Tier: ${badge} (${delegate?.feeAmount || ''}) | Org: ${institution} | Status: VERIFIED | NSIT Bihta (23-24 Jul 2027)`;
  const qrSvg = buildQrSvg(qrPayload);

  const safePhoto =
    typeof photoDataUrl === 'string' &&
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photoDataUrl)
      ? photoDataUrl
      : '';

  const portraitHtml = safePhoto
    ? `<img src="${safePhoto}" alt="${escapeHtml(fullName)}" style="width:100%;height:100%;object-fit:cover;display:block;" />`
    : `<svg viewBox="0 0 96 96" style="width:100%;height:100%;display:block;" aria-hidden="true"><circle cx="48" cy="36" r="15" fill="none" stroke="#7B1123" stroke-width="2.4" /><path d="M21 82c4-16 15-24 27-24s23 8 27 24" fill="none" stroke="#7B1123" stroke-width="2.4" stroke-linecap="round" /></svg>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ETIMS 2027 Official Delegate I-Card — ${escapeHtml(delegateId)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Segoe UI', Roboto, Arial, sans-serif;
      background: #F3EDE3;
      color: #1C1917;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 24px 14px;
    }
    .icard {
      width: 100%;
      max-width: 356px;
      border: 2px solid #BF982E;
      border-radius: 22px;
      background: #FAF8F5;
      overflow: hidden;
      box-shadow: 0 18px 40px rgba(28, 25, 23, 0.16);
    }
    .hdr {
      position: relative;
      background: linear-gradient(135deg, #4A0D1C 0%, #680E1E 60%, #7B1123 100%);
      padding: 12px 18px 16px;
      color: #FFFFFF;
      overflow: hidden;
    }
    .slot {
      width: 56px;
      height: 10px;
      margin: 0 auto 12px;
      border-radius: 999px;
      background: #FAF8F5;
      border: 1.5px solid #BF982E;
      position: relative;
      z-index: 2;
    }
    .hdr-row {
      display: flex;
      align-items: center;
      gap: 12px;
      position: relative;
      z-index: 2;
    }
    .logo-box {
      width: 48px;
      height: 48px;
      flex-shrink: 0;
      border-radius: 12px;
      background: #FFFFFF;
      border: 1.5px solid #BF982E;
      padding: 4px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .logo-box img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .overline {
      font-family: Consolas, monospace;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      color: #F3D993;
    }
    .conf-title {
      font-family: Georgia, serif;
      font-size: 20px;
      font-weight: 900;
      line-height: 1.08;
      color: #FFFFFF;
      margin-top: 2px;
    }
    .conf-sub {
      font-size: 10.5px;
      color: rgba(255, 255, 255, 0.86);
      margin-top: 3px;
    }
    .gold-band {
      background: linear-gradient(90deg, #B89027 0%, #E8CC7A 50%, #B89027 100%);
      border-top: 1px solid #9F7B1E;
      border-bottom: 1px solid #9F7B1E;
      padding: 6px 14px;
      text-align: center;
      font-family: Consolas, monospace;
      font-size: 9.5px;
      font-weight: 900;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #3D0912;
    }
    .body {
      position: relative;
      padding: 20px 20px 16px;
      text-align: center;
      background: #FAF8F5;
      overflow: hidden;
    }
    .photo-outer {
      width: 102px;
      height: 102px;
      margin: 0 auto;
      border-radius: 18px;
      border: 2.5px solid #BF982E;
      background: #FFFFFF;
      padding: 4px;
      position: relative;
      z-index: 2;
    }
    .photo-inner {
      width: 100%;
      height: 100%;
      border-radius: 12px;
      overflow: hidden;
      background: #F5EFE6;
      border: 1px solid #E7E0D6;
    }
    .badge-pill {
      display: inline-block;
      margin-top: 14px;
      border-radius: 999px;
      background: #680E1E;
      border: 1px solid rgba(191, 152, 46, 0.75);
      padding: 4px 14px;
      font-family: Consolas, monospace;
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #F3D993;
      position: relative;
      z-index: 2;
    }
    .name {
      font-family: Georgia, serif;
      font-size: 22px;
      font-weight: 900;
      color: #1C1917;
      line-height: 1.15;
      margin-top: 10px;
      position: relative;
      z-index: 2;
    }
    .inst {
      font-size: 12px;
      font-weight: 600;
      color: #44403C;
      margin-top: 4px;
      position: relative;
      z-index: 2;
    }
    .role-tag {
      display: inline-block;
      margin-top: 6px;
      border-radius: 6px;
      border: 1px solid rgba(123, 17, 35, 0.25);
      background: #FFFFFF;
      padding: 3px 10px;
      font-size: 11px;
      font-weight: 700;
      color: #7B1123;
      position: relative;
      z-index: 2;
    }
    .id-box {
      margin-top: 16px;
      border-radius: 16px;
      border: 1.5px solid rgba(191, 152, 46, 0.7);
      background: #FFFFFF;
      padding: 10px 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      text-align: left;
      position: relative;
      z-index: 2;
    }
    .id-label {
      font-family: Consolas, monospace;
      font-size: 8.5px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #78716C;
    }
    .id-val {
      font-family: Consolas, monospace;
      font-size: 14px;
      font-weight: 900;
      color: #680E1E;
      margin-top: 2px;
    }
    .verified-pill {
      display: inline-block;
      margin-top: 6px;
      border-radius: 999px;
      background: #ECFDF5;
      border: 1px solid #6EE7B7;
      padding: 2px 9px;
      font-family: Consolas, monospace;
      font-size: 8.5px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #065F46;
    }
    .qr-wrap {
      width: 66px;
      height: 66px;
      flex-shrink: 0;
      border-radius: 8px;
      border: 1px solid #E7E0D6;
      background: #FFFFFF;
      padding: 2px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .ftr {
      background: #680E1E;
      border-top: 1.5px solid #BF982E;
      padding: 10px 16px;
      text-align: center;
      font-size: 10px;
      font-weight: 600;
      line-height: 1.4;
      color: #F3D993;
    }
    .actions {
      margin-top: 16px;
      text-align: center;
    }
    .btn {
      background: #7B1123;
      color: #FFFFFF;
      border: 1.5px solid #BF982E;
      border-radius: 10px;
      padding: 10px 22px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    @page { size: A4; margin: 14mm; }
    @media print {
      body { background: #FFFFFF; min-height: auto; padding: 0; }
      .icard { box-shadow: none; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .actions { display: none; }
    }
  </style>
</head>
<body>
  <div class="icard">
    <div class="hdr">
      <svg viewBox="0 0 356 110" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;" preserveAspectRatio="none" aria-hidden="true">
        <path d="M220,-15 C265,25 295,65 360,95" fill="none" stroke="#BF982E" stroke-opacity="0.32" stroke-width="1" />
        <path d="M250,-20 C295,20 320,58 360,78" fill="none" stroke="#F3D993" stroke-opacity="0.22" stroke-width="1" />
        <circle cx="328" cy="18" r="68" fill="#FFFFFF" fill-opacity="0.04" stroke="#BF982E" stroke-opacity="0.22" stroke-width="0.9" />
      </svg>
      <div class="slot"></div>
      <div class="hdr-row">
        <div class="logo-box">
          <img src="https://etims--2027.vercel.app/assets/etims-logo.png" alt="ETIMS 2027 Logo" />
        </div>
        <div>
          <div class="overline">1st National Conference</div>
          <div class="conf-title">ETIMS 2027</div>
          <div class="conf-sub">NSIT Campus &bull; Bihta, Patna</div>
        </div>
      </div>
    </div>

    <div class="gold-band">Official Delegate I-Card &bull; 23–24 July 2027</div>

    <div class="body">
      <svg viewBox="0 0 356 340" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;" preserveAspectRatio="none" aria-hidden="true">
        <path d="M-20,65 C75,110 85,235 -15,285" fill="none" stroke="#BF982E" stroke-opacity="0.28" stroke-width="1" />
        <path d="M-25,85 C60,125 68,225 -20,265" fill="none" stroke="#7B1123" stroke-opacity="0.14" stroke-width="0.9" />
        <path d="M376,45 C278,105 276,230 376,285" fill="none" stroke="#BF982E" stroke-opacity="0.28" stroke-width="1" />
        <path d="M380,68 C296,120 293,220 380,268" fill="none" stroke="#7B1123" stroke-opacity="0.14" stroke-width="0.9" />
      </svg>

      <div class="photo-outer">
        <div class="photo-inner">${portraitHtml}</div>
      </div>

      <div class="badge-pill">${escapeHtml(badge)}</div>
      <div class="name">${escapeHtml(fullName)}</div>
      <div class="inst">${escapeHtml(institution)}</div>
      <div class="role-tag">${escapeHtml(role)}</div>

      <div class="id-box">
        <div>
          <div class="id-label">Delegate Pass ID</div>
          <div class="id-val">${escapeHtml(delegateId)}</div>
          <div class="verified-pill">&#10003; VERIFIED PASS</div>
        </div>
        <div class="qr-wrap">${qrSvg}</div>
      </div>
    </div>

    <div class="ftr">
      Make sure to bring a printed copy of this slip &amp; I-Card to the conference.
    </div>
  </div>

  <div class="actions">
    <button class="btn" onclick="window.print()">Print / Save I-Card as PDF</button>
  </div>
</body>
</html>`;
}
