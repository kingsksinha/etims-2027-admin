import fs from 'node:fs';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import QRCode from 'qrcode';

function toWinAnsiSafe(val: unknown): string {
  return String(val ?? '')
    .replace(/₹/g, 'Rs. ')
    .replace(/–|—/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hexRgb(hex: string) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

const C = {
  maroonDark: hexRgb('520A17'),
  maroon: hexRgb('680E1E'),
  maroonBright: hexRgb('7B1123'),
  gold: hexRgb('BF982E'),
  goldLight: hexRgb('E8CC7A'),
  goldSoft: hexRgb('F3D993'),
  goldBorder: hexRgb('9F7B1E'),
  cream: hexRgb('FAF8F5'),
  warmBorder: hexRgb('E7E0D6'),
  ink: hexRgb('1C1917'),
  muted: hexRgb('57534E'),
  white: hexRgb('FFFFFF'),
  greenBg: hexRgb('ECFDF5'),
  greenBorder: hexRgb('6EE7B7'),
  greenText: hexRgb('065F46'),
};

function drawCenteredText(
  page: PDFPage,
  text: string,
  centerX: number,
  y: number,
  font: PDFFont,
  size: number,
  color: ReturnType<typeof rgb>
) {
  const width = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: centerX - width / 2, y, font, size, color });
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number, maxLines = 2): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length === maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

async function loadLogoBytes(): Promise<Uint8Array | null> {
  try {
    const localUrl = new URL('./etims-logo.png', import.meta.url);
    return new Uint8Array(fs.readFileSync(localUrl));
  } catch {
    try {
      const res = await fetch('https://etims--2027.vercel.app/assets/etims-logo.png', {
        signal: AbortSignal.timeout(2500),
      });
      if (!res.ok) return null;
      return new Uint8Array(await res.arrayBuffer());
    } catch {
      return null;
    }
  }
}

export async function buildDelegateICardPdfBase64(
  delegate: any,
  photoDataUrl?: string | null
): Promise<string> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait

  const fontSans = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontSansBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontSerifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const fontMonoBold = await pdfDoc.embedFont(StandardFonts.CourierBold);

  const delegateId = toWinAnsiSafe(delegate?.delegateId || 'ETIMS27');
  const fullName = toWinAnsiSafe(delegate?.fullName || 'Delegate');
  const institution = toWinAnsiSafe(delegate?.institution || 'NSIT Bihta');
  const role = toWinAnsiSafe(delegate?.presentationType || 'Conference Delegate');
  const badge = toWinAnsiSafe(delegate?.badge || delegate?.category || 'Delegate').toUpperCase();
  const qrPayload = toWinAnsiSafe(
    `ETIMS 2027 | PASS: ${delegateId} | Name: ${fullName} | Tier: ${badge} (${delegate?.feeAmount || ''}) | Org: ${institution} | Status: VERIFIED | NSIT Bihta (23-24 Jul 2027)`
  );

  // Page top print instruction
  drawCenteredText(
    page,
    'ETIMS 2027 OFFICIAL DELEGATE CREDENTIAL  •  PRINT ON A4 AT 100% SCALE',
    297.64,
    796,
    fontMonoBold,
    9,
    C.maroonBright
  );

  // Card dimensions centered in upper-middle of A4 with generous cut spacing
  const cardW = 280;
  const cardH = 432;
  const cardX = (595.28 - cardW) / 2;
  const cardY = 316;
  const centerX = cardX + cardW / 2;
  const cutPad = 14;
  const cutX = cardX - cutPad;
  const cutY = cardY - cutPad;
  const cutW = cardW + cutPad * 2;
  const cutH = cardH + cutPad * 2;

  // Outer dashed cut-guide box with 14pt spacing around card
  page.drawRectangle({
    x: cutX,
    y: cutY,
    width: cutW,
    height: cutH,
    borderColor: C.muted,
    borderWidth: 0.9,
    borderDashArray: [5, 4],
  });

  // Corner crop marks (L-shaped print registration marks)
  const tick = 10;
  const corners: Array<[number, number, number, number]> = [
    [cutX, cutY + cutH, 1, -1],
    [cutX + cutW, cutY + cutH, -1, -1],
    [cutX, cutY, 1, 1],
    [cutX + cutW, cutY, -1, 1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    page.drawLine({ start: { x: cx - dx * 6, y: cy }, end: { x: cx + dx * tick, y: cy }, color: C.maroonBright, thickness: 1 });
    page.drawLine({ start: { x: cx, y: cy - dy * 6 }, end: { x: cx, y: cy + dy * tick }, color: C.maroonBright, thickness: 1 });
  }

  page.drawText('CUT ALONG DOTTED LINE', {
    x: cutX + 6,
    y: cutY + cutH + 5,
    font: fontMonoBold,
    size: 7,
    color: C.muted,
  });

  // Main Cream Card Body + Gold Outer Border
  page.drawRectangle({
    x: cardX,
    y: cardY,
    width: cardW,
    height: cardH,
    color: C.cream,
    borderColor: C.gold,
    borderWidth: 2,
  });

  // Maroon Header (top 94pt)
  const hdrH = 94;
  const hdrY = cardY + cardH - hdrH;
  page.drawRectangle({
    x: cardX,
    y: hdrY,
    width: cardW,
    height: hdrH,
    color: C.maroon,
  });

  // Subtle decorative architectural lines in header
  page.drawLine({
    start: { x: cardX + cardW - 60, y: hdrY + hdrH },
    end: { x: cardX + cardW, y: hdrY + 28 },
    color: C.gold,
    thickness: 0.8,
    opacity: 0.35,
  });
  page.drawLine({
    start: { x: cardX + cardW - 35, y: hdrY + hdrH },
    end: { x: cardX + cardW, y: hdrY + 48 },
    color: C.goldSoft,
    thickness: 0.8,
    opacity: 0.25,
  });

  // Lanyard punch slot
  page.drawRectangle({
    x: centerX - 24,
    y: hdrY + hdrH - 17,
    width: 48,
    height: 8,
    color: C.cream,
    borderColor: C.gold,
    borderWidth: 1.2,
  });

  // Logo box
  const logoX = cardX + 16;
  const logoY = hdrY + 14;
  const logoSize = 44;
  page.drawRectangle({
    x: logoX,
    y: logoY,
    width: logoSize,
    height: logoSize,
    color: C.white,
    borderColor: C.gold,
    borderWidth: 1.2,
  });

  const logoBytes = await loadLogoBytes();
  if (logoBytes) {
    try {
      const logoImg = await pdfDoc.embedPng(logoBytes);
      page.drawImage(logoImg, {
        x: logoX + 3,
        y: logoY + 3,
        width: logoSize - 6,
        height: logoSize - 6,
      });
    } catch {
      // ignore if logo embed fails
    }
  }

  // Header text
  const textX = logoX + logoSize + 12;
  page.drawText('1ST NATIONAL CONFERENCE', {
    x: textX,
    y: logoY + 34,
    font: fontMonoBold,
    size: 7.5,
    color: C.goldSoft,
  });
  page.drawText('ETIMS 2027', {
    x: textX,
    y: logoY + 16,
    font: fontSerifBold,
    size: 18,
    color: C.white,
  });
  page.drawText('NSIT Campus • Bihta, Patna', {
    x: textX,
    y: logoY + 4,
    font: fontSans,
    size: 8.5,
    color: C.white,
    opacity: 0.9,
  });

  // Gold Band
  const bandH = 20;
  const bandY = hdrY - bandH;
  page.drawRectangle({
    x: cardX,
    y: bandY,
    width: cardW,
    height: bandH,
    color: C.goldLight,
    borderColor: C.goldBorder,
    borderWidth: 0.8,
  });
  drawCenteredText(
    page,
    'OFFICIAL DELEGATE I-CARD  •  23-24 JULY 2027',
    centerX,
    bandY + 7,
    fontMonoBold,
    7.8,
    C.maroonDark
  );

  // Portrait Box
  const photoSize = 82;
  const photoX = centerX - photoSize / 2;
  const photoY = bandY - 18 - photoSize;
  page.drawRectangle({
    x: photoX - 3,
    y: photoY - 3,
    width: photoSize + 6,
    height: photoSize + 6,
    color: C.white,
    borderColor: C.gold,
    borderWidth: 2,
  });

  let embeddedPhoto = false;
  if (typeof photoDataUrl === 'string' && photoDataUrl.startsWith('data:image/')) {
    const match = photoDataUrl.match(/^data:image\/(jpeg|jpg|png);base64,([A-Za-z0-9+/=]+)$/);
    if (match) {
      try {
        const bytes = Uint8Array.from(Buffer.from(match[2], 'base64'));
        const img = match[1] === 'png' ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);
        page.drawImage(img, { x: photoX, y: photoY, width: photoSize, height: photoSize });
        embeddedPhoto = true;
      } catch {
        embeddedPhoto = false;
      }
    }
  }
  if (!embeddedPhoto) {
    page.drawRectangle({
      x: photoX,
      y: photoY,
      width: photoSize,
      height: photoSize,
      color: hexRgb('F5EFE6'),
      borderColor: C.warmBorder,
      borderWidth: 1,
    });
    drawCenteredText(page, 'PHOTO', centerX, photoY + photoSize / 2 - 4, fontMonoBold, 9, C.muted);
  }

  // Category Pill
  const pillText = badge.slice(0, 26);
  const pillW = Math.min(cardW - 36, Math.max(110, fontMonoBold.widthOfTextAtSize(pillText, 7.5) + 24));
  const pillY = photoY - 24;
  page.drawRectangle({
    x: centerX - pillW / 2,
    y: pillY,
    width: pillW,
    height: 16,
    color: C.maroon,
    borderColor: C.gold,
    borderWidth: 0.8,
  });
  drawCenteredText(page, pillText, centerX, pillY + 5, fontMonoBold, 7.5, C.goldSoft);

  // Delegate Name
  const nameSize = fullName.length > 22 ? 14 : 17;
  const nameY = pillY - 22;
  drawCenteredText(page, fullName.slice(0, 34), centerX, nameY, fontSerifBold, nameSize, C.ink);

  // Institution (up to 2 lines)
  const instLines = wrapText(institution, fontSansBold, 9.5, cardW - 36, 2);
  let curY = nameY - 15;
  for (const line of instLines) {
    drawCenteredText(page, line, centerX, curY, fontSansBold, 9.5, C.muted);
    curY -= 12;
  }

  // Presentation Role Tag
  const roleW = Math.min(cardW - 40, fontSansBold.widthOfTextAtSize(role, 8.5) + 18);
  const roleY = curY - 6;
  page.drawRectangle({
    x: centerX - roleW / 2,
    y: roleY,
    width: roleW,
    height: 16,
    color: C.white,
    borderColor: C.warmBorder,
    borderWidth: 0.8,
  });
  drawCenteredText(page, role, centerX, roleY + 5, fontSansBold, 8.5, C.maroonBright);

  // Footer Notice Strip
  const ftrH = 28;
  page.drawRectangle({
    x: cardX,
    y: cardY,
    width: cardW,
    height: ftrH,
    color: C.maroon,
    borderColor: C.gold,
    borderWidth: 1,
  });
  drawCenteredText(
    page,
    'Make sure to bring a printed copy of this slip & I-Card to the conference.',
    centerX,
    cardY + 11,
    fontSansBold,
    7.2,
    C.goldSoft
  );

  // Pass ID + Vector QR Box
  const idBoxH = 66;
  const idBoxY = cardY + ftrH + 12;
  const idBoxX = cardX + 14;
  const idBoxW = cardW - 28;
  page.drawRectangle({
    x: idBoxX,
    y: idBoxY,
    width: idBoxW,
    height: idBoxH,
    color: C.white,
    borderColor: C.gold,
    borderWidth: 1.2,
  });

  page.drawText('DELEGATE PASS ID', {
    x: idBoxX + 12,
    y: idBoxY + idBoxH - 16,
    font: fontMonoBold,
    size: 7,
    color: C.muted,
  });
  page.drawText(delegateId, {
    x: idBoxX + 12,
    y: idBoxY + idBoxH - 34,
    font: fontMonoBold,
    size: 12,
    color: C.maroon,
  });

  // VERIFIED PASS pill
  page.drawRectangle({
    x: idBoxX + 12,
    y: idBoxY + 10,
    width: 78,
    height: 14,
    color: C.greenBg,
    borderColor: C.greenBorder,
    borderWidth: 0.8,
  });
  page.drawText('VERIFIED PASS', {
    x: idBoxX + 20,
    y: idBoxY + 14.5,
    font: fontMonoBold,
    size: 7,
    color: C.greenText,
  });

  // Draw crisp vector QR code
  const qr = QRCode.create(qrPayload, { errorCorrectionLevel: 'M' });
  const qrSize = qr.modules.size;
  const qrBoxSize = 52;
  const qrX = idBoxX + idBoxW - qrBoxSize - 10;
  const qrY = idBoxY + (idBoxH - qrBoxSize) / 2;
  const cell = qrBoxSize / (qrSize + 2);

  page.drawRectangle({
    x: qrX - 2,
    y: qrY - 2,
    width: qrBoxSize + 4,
    height: qrBoxSize + 4,
    color: C.white,
    borderColor: C.warmBorder,
    borderWidth: 0.8,
  });

  for (let r = 0; r < qrSize; r += 1) {
    for (let col = 0; col < qrSize; col += 1) {
      if (qr.modules.data[r * qrSize + col]) {
        page.drawRectangle({
          x: qrX + (col + 1) * cell,
          y: qrY + qrBoxSize - (r + 2) * cell,
          width: cell + 0.1,
          height: cell + 0.1,
          color: C.ink,
        });
      }
    }
  }

  // Step-by-step A4 Cutting & Venue Instructions Box below the card
  const guideX = 72;
  const guideW = 451.28;
  const guideH = 128;
  const guideY = 148;
  page.drawRectangle({
    x: guideX,
    y: guideY,
    width: guideW,
    height: guideH,
    color: C.cream,
    borderColor: C.gold,
    borderWidth: 1.2,
  });
  page.drawRectangle({
    x: guideX,
    y: guideY + guideH - 22,
    width: guideW,
    height: 22,
    color: C.maroon,
  });
  page.drawText('HOW TO PRINT, CUT & USE YOUR I-CARD (A4 SHEET)', {
    x: guideX + 14,
    y: guideY + guideH - 15,
    font: fontMonoBold,
    size: 8.5,
    color: C.goldSoft,
  });

  const steps: Array<[string, string]> = [
    ['1. PRINT AT 100%:', 'Print this A4 sheet at Actual Size (100% scale) on plain or thick 180-250 GSM paper.'],
    ['2. CUT CAREFULLY:', 'Cut along the outer dotted border (or trim neatly along the gold edge using the corner marks).'],
    ['3. PUNCH / POUCH:', 'Punch the top slot for a lanyard or place the trimmed I-Card inside a standard badge holder.'],
    ['4. BRING TO VENUE:', 'Carry this printed I-Card to the NSIT Registration Desk on 23-24 July 2027 for QR check-in.'],
  ];
  let stepY = guideY + guideH - 40;
  for (const [label, desc] of steps) {
    page.drawText(label, { x: guideX + 14, y: stepY, font: fontMonoBold, size: 8, color: C.maroonBright });
    page.drawText(desc, { x: guideX + 112, y: stepY, font: fontSans, size: 8.2, color: C.ink });
    stepY -= 21;
  }

  // Bottom A4 instruction footer
  drawCenteredText(
    page,
    'Venue: Netaji Subhas Institute of Technology (NSIT), Amhara, Bihta, Patna  •  etims2027@nsiterp.in',
    297.64,
    112,
    fontSans,
    8.5,
    C.muted
  );

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes).toString('base64');
}
