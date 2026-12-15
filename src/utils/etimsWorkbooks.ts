import type { AuditLogEntry, StoredDelegate, StoredSubmission } from '../types';
import { downloadExcelWorkbook, type ExcelCellInput, type ExcelSheet } from './excelExport';

export function parseFeeNumeric(feeAmount: string): number {
  const cleaned = String(feeAmount ?? '').replace(/₹|INR|Rs\.?|[\s,]/gi,'');
  return /^\d+(?:\.\d{1,2})?$/.test(cleaned) ? Number(cleaned) : 0;
}

function countWords(text?: string): number {
  const trimmed = String(text || '').trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function accommodationResponse(d: StoredDelegate): string {
  return d.accommodationRequested === true ? 'Yes' : d.accommodationRequested === false ? 'No' : 'No response';
}

export function exportDelegatesExcel(filename: string, delegates: StoredDelegate[]): void {
  const verifiedCount = delegates.filter((d) => d.utrVerified).length;
  const pendingCount = delegates.length - verifiedCount;
  const verifiedRevenue = delegates.reduce(
    (sum, d) => sum + (d.utrVerified ? parseFeeNumeric(d.feeAmount) : 0),
    0
  );
  const grossRevenue = delegates.reduce((sum, d) => sum + parseFeeNumeric(d.feeAmount), 0);
  const day1Count = delegates.filter((d) => d.checkedInDay1).length;
  const day2Count = delegates.filter((d) => d.checkedInDay2).length;
  const stamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

  const delegateRows: ExcelCellInput[][] = delegates.map((d) => [
    d.delegateId,
    d.fullName,
    d.category,
    d.badge || 'Delegate',
    { value: parseFeeNumeric(d.feeAmount), currency: true },
    d.presentationType,
    d.email,
    d.phone || 'N/A',
    d.institution || 'N/A',
    d.emailVerified ? 'Verified' : 'Legacy',
    d.paymentMode,
    d.utrNumber || 'N/A',
    d.utrVerified ? 'Verified' : d.rejectionReason ? 'Correction requested' : 'Pending Check',
    d.utrVerifiedAt || (d.utrVerified ? 'Verified' : '—'),
    d.checkedInDay1 ? 'Yes' : 'No',
    d.checkedInDay2 ? 'Yes' : 'No',
    d.registeredAt,
    accommodationResponse(d),
  ]);

  const lastRow = Math.max(5, delegates.length + 4);
  const totalsRow: ExcelCellInput[] = Array.from({ length: 18 }, () => '');
  totalsRow[0] = 'TOTAL';
  totalsRow[1] = `${delegates.length} Delegates`;
  totalsRow[4] = delegates.length > 0 ? { formula: `SUM(E5:E${lastRow})`, currency: true } : { value: 0, currency: true };
  totalsRow[12] = `${verifiedCount} Verified / ${pendingCount} Pending`;
  totalsRow[14] = day1Count;
  totalsRow[15] = day2Count;

  const delegatesSheet: ExcelSheet = {
    name: 'Delegates',
    title: 'ETIMS 2027 — Delegate & Finance Registry',
    subtitle: `Generated ${stamp} IST • ${delegates.length} Delegates (${verifiedCount} Verified, ${pendingCount} Pending)`,
    headers: [
      'Delegate ID',
      'Full Name',
      'Category',
      'Badge',
      'Tariff (INR)',
      'Participation Mode',
      'Email',
      'Phone',
      'Institution',
      'Email Verified',
      'Payment Mode',
      'UTR / Ref Number',
      'Finance Status',
      'Verified At',
      'Day 1 Check-In',
      'Day 2 Check-In',
      'Registered At',
      'Accommodation Requested',
    ],
    rows: delegateRows,
    totalsRow,
    currencyColumns: [4],
    statusColumns: [9, 12, 14, 15, 17],
  };

  // Category breakdown for Summary sheet
  const byCategory = new Map<
    string,
    { total: number; verified: number; verifiedAmt: number; grossAmt: number }
  >();
  for (const d of delegates) {
    const key = d.category || 'Uncategorized';
    const cur = byCategory.get(key) ?? { total: 0, verified: 0, verifiedAmt: 0, grossAmt: 0 };
    const fee = parseFeeNumeric(d.feeAmount);
    cur.total += 1;
    cur.grossAmt += fee;
    if (d.utrVerified) {
      cur.verified += 1;
      cur.verifiedAmt += fee;
    }
    byCategory.set(key, cur);
  }

  const summaryRows: ExcelCellInput[][] = [
    ['Total Registered Delegates', delegates.length, 'All categories combined', ''],
    ['Verified Payments', verifiedCount, 'UTR / Finance Desk confirmed', { value: verifiedRevenue, currency: true }],
    ['Pending Payments', pendingCount, 'Awaiting UTR verification', { value: grossRevenue - verifiedRevenue, currency: true }],
    ['Gross Registration Tariff', delegates.length, 'Verified + Pending combined', { value: grossRevenue, currency: true }],
    ['Day 1 Check-Ins', day1Count, '23 July 2027 attendance', ''],
    ['Day 2 Check-Ins', day2Count, '24 July 2027 attendance', ''],
    ['Accommodation Requested', delegates.filter(d => d.accommodationRequested === true).length, 'Yes responses only', ''],
    ['', '', '', ''],
    ['CATEGORY BREAKDOWN', 'Delegates', 'Verified', 'Verified Revenue (INR)'],
    ...Array.from(byCategory.entries()).map(([cat, stats]): ExcelCellInput[] => [
      cat,
      stats.total,
      stats.verified,
      { value: stats.verifiedAmt, currency: true },
    ]),
  ];

  const summarySheet: ExcelSheet = {
    name: 'Finance Summary',
    title: 'ETIMS 2027 — Finance & Attendance Summary',
    subtitle: `Snapshot as of ${stamp} IST`,
    headers: ['Metric / Category', 'Count', 'Notes / Verified', 'Amount (INR)'],
    rows: summaryRows,
    centerColumns: [1],
    currencyColumns: [3],
  };

  downloadExcelWorkbook(filename, [delegatesSheet, summarySheet]);
}

export function exportManuscriptsExcel(filename: string, submissions: StoredSubmission[]): void {
  const stamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  const acceptedCount = submissions.filter((s) => s.reviewStatus === 'Accepted').length;
  const underReviewCount = submissions.filter((s) => s.reviewStatus === 'Under Review').length;
  const plagiarismCount = submissions.filter((s) => s.reviewStatus === 'Plagiarism Check').length;
  const submittedCount = submissions.length - acceptedCount - underReviewCount - plagiarismCount;

  const manuscriptRows: ExcelCellInput[][] = submissions.map((s) => [
    s.trackingId,
    s.paperTitle,
    s.trackTitle,
    s.authorName,
    s.email,
    s.phone || 'N/A',
    s.institution || 'N/A',
    s.reviewStatus || 'Submitted',
    s.fileName || (s.hasFile ? 'Attached' : 'None'),
    s.fileSize || '—',
    countWords(s.abstract),
    s.submittedAt,
  ]);

  const manuscriptsSheet: ExcelSheet = {
    name: 'Manuscripts',
    title: 'ETIMS 2027 — Manuscript & Peer Review Registry',
    subtitle: `Generated ${stamp} IST • ${submissions.length} Submissions (${acceptedCount} Accepted, ${underReviewCount} Under Review, ${plagiarismCount} Plagiarism Check, ${submittedCount} Submitted)`,
    headers: [
      'Tracking ID',
      'Paper Title',
      'Track',
      'Author Name',
      'Email',
      'Phone',
      'Institution',
      'Review Status',
      'Manuscript File',
      'File Size',
      'Abstract Words',
      'Submitted At',
    ],
    rows: manuscriptRows,
    statusColumns: [7],
    centerColumns: [10],
  };

  const byTrack = new Map<string, { total: number; accepted: number; underReview: number }>();
  for (const s of submissions) {
    const key = s.trackTitle || 'General Track';
    const cur = byTrack.get(key) ?? { total: 0, accepted: 0, underReview: 0 };
    cur.total += 1;
    if (s.reviewStatus === 'Accepted') cur.accepted += 1;
    else if (s.reviewStatus === 'Under Review') cur.underReview += 1;
    byTrack.set(key, cur);
  }

  const summaryRows: ExcelCellInput[][] = [
    ['Total Manuscripts', submissions.length, 'All research tracks'],
    ['Accepted', acceptedCount, 'Approved for presentation'],
    ['Under Review', underReviewCount, 'Assigned to track reviewers'],
    ['Plagiarism Check', plagiarismCount, 'Undergoing similarity screening'],
    ['Submitted (New)', submittedCount, 'Awaiting initial screening'],
    ['', '', ''],
    ['TRACK BREAKDOWN', 'Submissions', 'Accepted / Under Review'],
    ...Array.from(byTrack.entries()).map(([track, stats]): ExcelCellInput[] => [
      track,
      stats.total,
      `${stats.accepted} Accepted / ${stats.underReview} Under Review`,
    ]),
  ];

  const summarySheet: ExcelSheet = {
    name: 'Review Summary',
    title: 'ETIMS 2027 — Submission & Peer Review Summary',
    subtitle: `Snapshot as of ${stamp} IST`,
    headers: ['Metric / Research Track', 'Count', 'Details'],
    rows: summaryRows,
    centerColumns: [1],
  };

  downloadExcelWorkbook(filename, [manuscriptsSheet, summarySheet]);
}

export function exportAuditExcel(filename: string, entries: AuditLogEntry[]): void {
  const stamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  const sheet: ExcelSheet = {
    name: 'Audit Log',
    title: 'ETIMS 2027 — Secretariat Security & Audit Log',
    subtitle: `Generated ${stamp} IST • ${entries.length} Events`,
    headers: ['Timestamp', 'Actor', 'IP Address', 'Action', 'Target ID', 'Detail'],
    rows: entries.map((e) => [e.timestamp, e.actor, e.ip || 'N/A', e.action, e.targetId, e.detail]),
  };
  downloadExcelWorkbook(filename, [sheet]);
}
