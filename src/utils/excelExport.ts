/**
 * Zero-dependency OOXML (.xlsx) workbook generator with ETIMS 2027 branding:
 * - Maroon & Gold title banner + metadata subtitle
 * - Styled column headers with frozen pane & AutoFilter
 * - Alternating row shading, thin borders, INR currency formatting, and SUM formulas
 * - Status badge cell styling (Verified/Accepted = green, Pending/Under Review = amber)
 */

export type ExcelCellInput =
  | string
  | number
  | boolean
  | null
  | undefined
  | { formula: string; currency?: boolean }
  | { value: number; currency?: boolean };

export interface ExcelSheet {
  name: string;
  title: string;
  subtitle?: string;
  headers: string[];
  rows: ExcelCellInput[][];
  totalsRow?: ExcelCellInput[];
  currencyColumns?: number[];
  statusColumns?: number[];
  centerColumns?: number[];
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[\\/*?:[\]]/g, ' ').trim();
  return (cleaned || 'Sheet').slice(0, 31);
}

function colLetter(indexZeroBased: number): string {
  let n = indexZeroBased + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function safeText(val: unknown): string {
  const str = String(val ?? '');
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}

// Style IDs matching xl/styles.xml cellXfs order
const STYLE = {
  DEFAULT: 0,
  TITLE_BANNER: 1,
  SUBTITLE: 2,
  HEADER: 3,
  DATA_EVEN: 4,
  DATA_ODD: 5,
  DATA_EVEN_CENTER: 6,
  DATA_ODD_CENTER: 7,
  CURRENCY_EVEN: 8,
  CURRENCY_ODD: 9,
  STATUS_GREEN: 10,
  STATUS_AMBER: 11,
  STATUS_BLUE: 12,
  TOTAL_LABEL: 13,
  TOTAL_CURRENCY: 14,
  TOTAL_NUMBER: 15,
} as const;

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="&quot;&#8377;&quot;#,##0"/>
    <numFmt numFmtId="165" formatCode="#,##0"/>
  </numFmts>
  <fonts count="8">
    <font><sz val="10"/><color rgb="FF1C1917"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><i/><sz val="9"/><color rgb="FF57534E"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFF3D993"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF166534"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF92400E"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF1E40AF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF7B1123"/><name val="Calibri"/></font>
  </fonts>
  <fills count="10">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF7B1123"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFAF8F5"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFDFBF7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEFF6FF"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF5EFE6"/></patternFill></fill>
  </fills>
  <borders count="4">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFE7E0D6"/></left>
      <right style="thin"><color rgb="FFE7E0D6"/></right>
      <top style="thin"><color rgb="FFE7E0D6"/></top>
      <bottom style="thin"><color rgb="FFE7E0D6"/></bottom>
    </border>
    <border>
      <left style="thin"><color rgb="FF5C0D1A"/></left>
      <right style="thin"><color rgb="FF5C0D1A"/></right>
      <top style="thin"><color rgb="FF5C0D1A"/></top>
      <bottom style="medium"><color rgb="FFBF982E"/></bottom>
    </border>
    <border>
      <left style="thin"><color rgb="FFE7E0D6"/></left>
      <right style="thin"><color rgb="FFE7E0D6"/></right>
      <top style="medium"><color rgb="FFBF982E"/></top>
      <bottom style="double"><color rgb="FF7B1123"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="16">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="6" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="7" fillId="9" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="164" fontId="7" fillId="9" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="7" fillId="9" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function resolveStatusStyle(raw: string): number | null {
  const norm = raw.trim().toLowerCase();
  if (norm === 'verified' || norm === 'yes' || norm === 'accepted' || norm === 'paid & verified') {
    return STYLE.STATUS_GREEN;
  }
  if (norm === 'pending check' || norm === 'pending' || norm === 'under review' || norm === 'no') {
    return STYLE.STATUS_AMBER;
  }
  if (norm === 'submitted' || norm === 'legacy') {
    return STYLE.STATUS_BLUE;
  }
  return null;
}

function renderCellXml(
  ref: string,
  cell: ExcelCellInput,
  styleId: number
): { xml: string; displayLen: number } {
  if (cell !== null && typeof cell === 'object' && 'formula' in cell) {
    return {
      xml: `<c r="${ref}" s="${styleId}"><f>${escapeXml(cell.formula)}</f></c>`,
      displayLen: 12,
    };
  }
  if (cell !== null && typeof cell === 'object' && 'value' in cell) {
    const num = Number.isFinite(cell.value) ? cell.value : 0;
    return {
      xml: `<c r="${ref}" s="${styleId}"><v>${num}</v></c>`,
      displayLen: String(num).length + 3,
    };
  }
  if (typeof cell === 'number' && Number.isFinite(cell)) {
    return {
      xml: `<c r="${ref}" s="${styleId}"><v>${cell}</v></c>`,
      displayLen: String(cell).length + 2,
    };
  }
  if (typeof cell === 'boolean') {
    const txt = cell ? 'Yes' : 'No';
    return {
      xml: `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t>${txt}</t></is></c>`,
      displayLen: txt.length,
    };
  }
  const str = safeText(cell);
  return {
    xml: `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t>${escapeXml(str)}</t></is></c>`,
    displayLen: str.length,
  };
}

function buildWorksheetXml(sheet: ExcelSheet): string {
  const colCount = Math.max(1, sheet.headers.length);
  const currencySet = new Set(sheet.currencyColumns ?? []);
  const statusSet = new Set(sheet.statusColumns ?? []);
  const centerSet = new Set(sheet.centerColumns ?? []);
  const widths = sheet.headers.map((h) => Math.max(12, h.length + 4));

  const rowXmls: string[] = [];

  // Row 1: Title banner
  const lastCol = colLetter(colCount - 1);
  rowXmls.push(
    `<row r="1" ht="28" customHeight="1"><c r="A1" t="inlineStr" s="${STYLE.TITLE_BANNER}"><is><t>${escapeXml(
      sheet.title
    )}</t></is></c></row>`
  );

  // Row 2: Subtitle
  const subtitle = sheet.subtitle || `Generated ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`;
  rowXmls.push(
    `<row r="2" ht="20" customHeight="1"><c r="A2" t="inlineStr" s="${STYLE.SUBTITLE}"><is><t>${escapeXml(
      subtitle
    )}</t></is></c></row>`
  );

  // Row 3: Blank spacer
  rowXmls.push(`<row r="3" ht="8" customHeight="1"/>`);

  // Row 4: Headers
  const headerCells = sheet.headers
    .map((h, idx) => {
      const ref = `${colLetter(idx)}4`;
      return `<c r="${ref}" t="inlineStr" s="${STYLE.HEADER}"><is><t>${escapeXml(h)}</t></is></c>`;
    })
    .join('');
  rowXmls.push(`<row r="4" ht="24" customHeight="1">${headerCells}</row>`);

  // Data rows starting at Row 5
  sheet.rows.forEach((row, rIdx) => {
    const excelRow = rIdx + 5;
    const isOdd = rIdx % 2 === 1;
    const cellsXml: string[] = [];

    for (let cIdx = 0; cIdx < colCount; cIdx++) {
      const val = row[cIdx];
      const ref = `${colLetter(cIdx)}${excelRow}`;
      let styleId: number = isOdd ? STYLE.DATA_ODD : STYLE.DATA_EVEN;

      if (currencySet.has(cIdx) || (val !== null && typeof val === 'object' && 'currency' in val && val.currency)) {
        styleId = isOdd ? STYLE.CURRENCY_ODD : STYLE.CURRENCY_EVEN;
      } else if (statusSet.has(cIdx)) {
        const badge = resolveStatusStyle(String(val ?? ''));
        if (badge !== null) styleId = badge;
      } else if (centerSet.has(cIdx)) {
        styleId = isOdd ? STYLE.DATA_ODD_CENTER : STYLE.DATA_EVEN_CENTER;
      }

      const rendered = renderCellXml(ref, val, styleId);
      cellsXml.push(rendered.xml);
      widths[cIdx] = Math.min(48, Math.max(widths[cIdx], rendered.displayLen + 3));
    }

    rowXmls.push(`<row r="${excelRow}" ht="20" customHeight="1">${cellsXml.join('')}</row>`);
  });

  // Optional totals row
  if (sheet.totalsRow && sheet.totalsRow.length > 0) {
    const totalRowNum = sheet.rows.length + 5;
    const cellsXml: string[] = [];
    for (let cIdx = 0; cIdx < colCount; cIdx++) {
      const val = sheet.totalsRow[cIdx];
      const ref = `${colLetter(cIdx)}${totalRowNum}`;
      let styleId: number = STYLE.TOTAL_LABEL;
      if (currencySet.has(cIdx) || (val !== null && typeof val === 'object' && 'currency' in val && val.currency)) {
        styleId = STYLE.TOTAL_CURRENCY;
      } else if (
        typeof val === 'number' ||
        (val !== null && typeof val === 'object' && ('formula' in val || 'value' in val))
      ) {
        styleId = STYLE.TOTAL_NUMBER;
      }
      const rendered = renderCellXml(ref, val, styleId);
      cellsXml.push(rendered.xml);
      widths[cIdx] = Math.min(48, Math.max(widths[cIdx], rendered.displayLen + 3));
    }
    rowXmls.push(`<row r="${totalRowNum}" ht="22" customHeight="1">${cellsXml.join('')}</row>`);
  }

  const colsXml = widths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const lastDataRow = Math.max(4, sheet.rows.length + 4);
  const autoFilterXml = `<autoFilter ref="A4:${lastCol}${lastDataRow}"/>`;
  const mergeCellsXml =
    colCount > 1
      ? `<mergeCells count="2"><mergeCell ref="A1:${lastCol}1"/><mergeCell ref="A2:${lastCol}2"/></mergeCells>`
      : '';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowXmls.join('')}</sheetData>
  ${autoFilterXml}
  ${mergeCellsXml}
</worksheet>`;
}

// --- Minimal CRC32 + ZIP Store builder ---
const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(files: Array<{ path: string; content: string }>): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.path);
    const dataBytes = encoder.encode(file.content);
    const crc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true); // UTF-8
    cv.setUint16(10, 0, true); // STORE
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, eocd] as BlobPart[], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export function downloadExcelWorkbook(filename: string, sheets: ExcelSheet[]): void {
  const safeSheets = sheets.map((s, idx) => ({
    ...s,
    name: sanitizeSheetName(s.name || `Sheet ${idx + 1}`),
  }));

  const contentTypesOverrides = safeSheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${contentTypesOverrides}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const sheetsListXml = safeSheets
    .map((s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join('');

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${sheetsListXml}</sheets>
</workbook>`;

  const workbookRelsList = safeSheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('');

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${workbookRelsList}
  <Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const files: Array<{ path: string; content: string }> = [
    { path: '[Content_Types].xml', content: contentTypesXml },
    { path: '_rels/.rels', content: rootRelsXml },
    { path: 'xl/workbook.xml', content: workbookXml },
    { path: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { path: 'xl/styles.xml', content: STYLES_XML },
    ...safeSheets.map((s, i) => ({
      path: `xl/worksheets/sheet${i + 1}.xml`,
      content: buildWorksheetXml(s),
    })),
  ];

  const blob = buildZip(files);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
