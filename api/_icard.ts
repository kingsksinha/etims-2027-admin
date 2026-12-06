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
  maroonDark: hexRgb('4E0916'),
  maroon: hexRgb('680E1E'),
  maroonBright: hexRgb('7B1123'),
  gold: hexRgb('BF982E'),
  goldLight: hexRgb('E5C56B'),
  goldSoft: hexRgb('F3D993'),
  goldBorder: hexRgb('9F7B1E'),
  cream: hexRgb('FAF8F5'),
  warmBorder: hexRgb('E2D9CC'),
  ink: hexRgb('1C1917'),
  muted: hexRgb('57534E'),
  white: hexRgb('FFFFFF'),
  greenSolid: hexRgb('15803D'),
};

/**
 * Builds an SVG rounded-rect path in SVG coordinates (0,0 top-left, +y down).
 */
function roundedRectSvg(w: number, h: number, rTop: number, rBottom = rTop): string {
  const rt = Math.min(rTop, w / 2, h / 2);
  const rb = Math.min(rBottom, w / 2, h / 2);
  return [
    `M ${rt} 0`,
    `L ${w - rt} 0`,
    `Q ${w} 0 ${w} ${rt}`,
    `L ${w} ${h - rb}`,
    `Q ${w} ${h} ${w - rb} ${h}`,
    `L ${rb} ${h}`,
    `Q 0 ${h} 0 ${h - rb}`,
    `L 0 ${rt}`,
    `Q 0 0 ${rt} 0`,
    'Z',
  ].join(' ');
}

function drawRoundedBox(
  page: PDFPage,
  x: number,
  yBottom: number,
  w: number,
  h: number,
  rTop: number,
  rBottom: number,
  opts: {
    color?: ReturnType<typeof rgb>;
    borderColor?: ReturnType<typeof rgb>;
    borderWidth?: number;
    opacity?: number;
  }
) {
  page.drawSvgPath(roundedRectSvg(w, h, rTop, rBottom), {
    x,
    y: yBottom + h,
    color: opts.color,
    borderColor: opts.borderColor,
    borderWidth: opts.borderWidth,
    opacity: opts.opacity,
  });
}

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
  const cardW = 284;
  const cardH = 442;
  const cardX = (595.28 - cardW) / 2;
  const cardY = 308;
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

  // Corner crop marks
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

  // Main Cream Rounded Card Body
  drawRoundedBox(page, cardX, cardY, cardW, cardH, 18, 18, {
    color: C.cream,
    borderColor: C.gold,
    borderWidth: 2,
  });

  // Sweeping architectural curves on cream body (clipped visually inside card margins)
  page.drawSvgPath('M 0 35 C 58 88 58 190 0 245', {
    x: cardX + 2,
    y: cardY + cardH - 125,
    borderColor: C.gold,
    borderWidth: 0.9,
    opacity: 0.35,
  });
  page.drawSvgPath('M 0 58 C 44 102 44 176 0 220', {
    x: cardX + 2,
    y: cardY + cardH - 125,
    borderColor: C.maroonBright,
    borderWidth: 0.7,
    opacity: 0.18,
  });
  page.drawSvgPath('M 60 25 C 2 85 2 190 60 250', {
    x: cardX + cardW - 62,
    y: cardY + cardH - 125,
    borderColor: C.gold,
    borderWidth: 0.9,
    opacity: 0.35,
  });
  page.drawSvgPath('M 60 48 C 16 98 16 178 60 228', {
    x: cardX + cardW - 62,
    y: cardY + cardH - 125,
    borderColor: C.maroonBright,
    borderWidth: 0.7,
    opacity: 0.18,
  });

  // Rounded Maroon Header (top 94pt)
  const hdrH = 94;
  const hdrY = cardY + cardH - hdrH;
  drawRoundedBox(page, cardX, hdrY, cardW, hdrH, 18, 0, {
    color: C.maroon,
  });

  // Curved arcs inside header top-right
  page.drawSvgPath('M 0 0 C 32 32 54 62 85 90', {
    x: cardX + cardW - 86,
    y: hdrY + hdrH - 2,
    borderColor: C.gold,
    borderWidth: 0.9,
    opacity: 0.38,
  });
  page.drawSvgPath('M 22 0 C 48 28 65 52 85 70', {
    x: cardX + cardW - 86,
    y: hdrY + hdrH - 2,
    borderColor: C.goldSoft,
    borderWidth: 0.8,
    opacity: 0.25,
  });

  // Rounded Lanyard Punch Slot
  drawRoundedBox(page, centerX - 24, hdrY + hdrH - 18, 48, 9, 4.5, 4.5, {
    color: C.cream,
    borderColor: C.gold,
    borderWidth: 1.2,
  });

  // Rounded Logo Box
  const logoX = cardX + 18;
  const logoY = hdrY + 14;
  const logoSize = 44;
  drawRoundedBox(page, logoX, logoY, logoSize, logoSize, 9, 9, {
    color: C.white,
    borderColor: C.gold,
    borderWidth: 1.3,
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
    y: logoY + 15,
    font: fontSerifBold,
    size: 19,
    color: C.white,
  });
  page.drawText('NSIT Campus • Bihta, Patna', {
    x: textX,
    y: logoY + 3,
    font: fontSans,
    size: 8.5,
    color: C.white,
    opacity: 0.9,
  });

  // Brushed-Gold Band
  const bandH = 21;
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
    bandY + 7.5,
    fontMonoBold,
    7.8,
    C.maroonDark
  );

  // Rounded Gold Portrait Frame (4:5 portrait matching 400x500 upload)
  const photoW = 74;
  const photoH = 92;
  const photoX = centerX - photoW / 2;
  const photoY = bandY - 16 - photoH;
  drawRoundedBox(page, photoX - 3, photoY - 3, photoW + 6, photoH + 6, 12, 12, {
    color: C.white,
    borderColor: C.gold,
    borderWidth: 2,
  });

  let embeddedPhoto = false;
  if (typeof photoDataUrl === 'string' && photoDataUrl.trim().length > 0) {
    const cleanUrl = photoDataUrl.trim();
    const match = cleanUrl.match(/^data:image\/(jpeg|jpg|png);base64,([\s\S]+)$/i);
    if (!match) {
      console.warn('[icard] unsupported photo mime', cleanUrl.slice(0, 40));
    } else {
      let attemptedBytes = 0;
      try {
        const rawBuf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
        // Copy into a fresh zero-offset Uint8Array: pdf-lib's JpegEmbedder uses
        // `new DataView(imageData.buffer)` without byteOffset, which fails on pooled Node Buffers.
        const bytes = new Uint8Array(rawBuf.buffer.slice(rawBuf.byteOffset, rawBuf.byteOffset + rawBuf.byteLength));
        attemptedBytes = bytes.length;
        if (bytes.length <= 100) {
          console.warn('[icard] photo byte length too small', bytes.length);
        } else {
          const isPngMagic =
            bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
          const isJpgMagic = bytes[0] === 0xff && bytes[1] === 0xd8;
          const img =
            isPngMagic || (!isJpgMagic && match[1].toLowerCase() === 'png')
              ? await pdfDoc.embedPng(bytes)
              : await pdfDoc.embedJpg(bytes);
          page.drawImage(img, { x: photoX, y: photoY, width: photoW, height: photoH });
          embeddedPhoto = true;
        }
      } catch (err) {
        console.warn('[icard embed photo error]', {
          error: err instanceof Error ? err.message : String(err),
          attemptedBytes,
          mime: match[1],
        });
        embeddedPhoto = false;
      }
    }
  }
  if (!embeddedPhoto) {
    drawRoundedBox(page, photoX, photoY, photoW, photoH, 9, 9, {
      color: hexRgb('F5EFE6'),
      borderColor: C.warmBorder,
      borderWidth: 1,
    });
    drawCenteredText(page, 'PHOTO', centerX, photoY + photoH / 2 - 4, fontMonoBold, 9, C.muted);
  } else {
    // Mask the 4 sharp corners of the embedded image so it sits cleanly with rounded corners inside the gold mat
    const r = 10;
    const topY = photoY + photoH;
    // Top-left
    page.drawSvgPath(`M 0 0 L ${r} 0 Q 0 0 0 ${r} Z`, { x: photoX, y: topY, color: C.white });
    // Top-right
    page.drawSvgPath(`M 0 0 L ${r} 0 L ${r} ${r} Q ${r} 0 0 0 Z`, {
      x: photoX + photoW - r,
      y: topY,
      color: C.white,
    });
    // Bottom-left
    page.drawSvgPath(`M 0 0 Q 0 ${r} ${r} ${r} L 0 ${r} Z`, {
      x: photoX,
      y: photoY + r,
      color: C.white,
    });
    // Bottom-right
    page.drawSvgPath(`M ${r} 0 L ${r} ${r} L 0 ${r} Q ${r} ${r} ${r} 0 Z`, {
      x: photoX + photoW - r,
      y: photoY + r,
      color: C.white,
    });
    drawRoundedBox(page, photoX - 3, photoY - 3, photoW + 6, photoH + 6, 12, 12, {
      borderColor: C.gold,
      borderWidth: 2,
    });
  }

  // Rounded Dark Maroon Category Pill
  const pillText = badge.slice(0, 26);
  const pillW = Math.min(cardW - 40, Math.max(118, fontMonoBold.widthOfTextAtSize(pillText, 7.6) + 28));
  const pillY = photoY - 26;
  drawRoundedBox(page, centerX - pillW / 2, pillY, pillW, 17, 8.5, 8.5, {
    color: C.maroonDark,
    borderColor: C.gold,
    borderWidth: 0.9,
  });
  drawCenteredText(page, pillText, centerX, pillY + 5.5, fontMonoBold, 7.6, C.goldSoft);

  // Delegate Name
  const nameSize = fullName.length > 22 ? 15 : 18;
  const nameY = pillY - 23;
  drawCenteredText(page, fullName.slice(0, 34), centerX, nameY, fontSerifBold, nameSize, C.ink);

  // Institution (up to 2 lines)
  const instLines = wrapText(institution, fontSansBold, 9.5, cardW - 36, 2);
  let curY = nameY - 15;
  for (const line of instLines) {
    drawCenteredText(page, line, centerX, curY, fontSansBold, 9.5, C.muted);
    curY -= 12;
  }

  // Rounded Presentation Role Tag
  const roleW = Math.min(cardW - 44, fontSansBold.widthOfTextAtSize(role, 8.5) + 22);
  const roleY = curY - 7;
  drawRoundedBox(page, centerX - roleW / 2, roleY, roleW, 17, 6, 6, {
    color: C.white,
    borderColor: C.gold,
    borderWidth: 0.8,
  });
  drawCenteredText(page, role, centerX, roleY + 5.5, fontSansBold, 8.5, C.maroonBright);

  // Rounded Footer Notice Strip
  const ftrH = 30;
  drawRoundedBox(page, cardX, cardY, cardW, ftrH, 0, 18, {
    color: C.maroon,
    borderColor: C.gold,
    borderWidth: 1,
  });
  drawCenteredText(
    page,
    'Make sure to bring a printed copy of this slip & I-Card to the conference.',
    centerX,
    cardY + 12,
    fontSansBold,
    7.1,
    C.goldSoft
  );

  // Rounded Pass ID + Vector QR Box
  const idBoxH = 68;
  const idBoxY = cardY + ftrH + 12;
  const idBoxX = cardX + 16;
  const idBoxW = cardW - 32;
  drawRoundedBox(page, idBoxX, idBoxY, idBoxW, idBoxH, 12, 12, {
    color: C.white,
    borderColor: C.gold,
    borderWidth: 1.2,
  });

  page.drawText('DELEGATE PASS ID', {
    x: idBoxX + 13,
    y: idBoxY + idBoxH - 16,
    font: fontMonoBold,
    size: 7,
    color: C.muted,
  });
  page.drawText(delegateId, {
    x: idBoxX + 13,
    y: idBoxY + idBoxH - 34,
    font: fontMonoBold,
    size: 12.5,
    color: C.maroon,
  });

  // Solid Green Rounded VERIFIED PASS Pill
  drawRoundedBox(page, idBoxX + 13, idBoxY + 10, 84, 15, 7.5, 7.5, {
    color: C.greenSolid,
  });
  page.drawText('VERIFIED PASS', {
    x: idBoxX + 23,
    y: idBoxY + 15,
    font: fontMonoBold,
    size: 7,
    color: C.white,
  });

  // Draw crisp vector QR code inside rounded box
  const qr = QRCode.create(qrPayload, { errorCorrectionLevel: 'M' });
  const qrSize = qr.modules.size;
  const qrBoxSize = 52;
  const qrX = idBoxX + idBoxW - qrBoxSize - 11;
  const qrY = idBoxY + (idBoxH - qrBoxSize) / 2;
  const cell = qrBoxSize / (qrSize + 2);

  drawRoundedBox(page, qrX - 3, qrY - 3, qrBoxSize + 6, qrBoxSize + 6, 7, 7, {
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
  const guideY = 140;
  drawRoundedBox(page, guideX, guideY, guideW, guideH, 10, 10, {
    color: C.cream,
    borderColor: C.gold,
    borderWidth: 1.2,
  });
  drawRoundedBox(page, guideX, guideY + guideH - 22, guideW, 22, 10, 0, {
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
    106,
    fontSans,
    8.5,
    C.muted
  );

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes).toString('base64');
}
