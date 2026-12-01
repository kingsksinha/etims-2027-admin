import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ShieldCheck,
  FileSpreadsheet,
  FileText,
  Users,
  IndianRupee,
  Clock,
  LogOut,
  BellRing,
  Mail,
  X,
  RefreshCw,
} from 'lucide-react';
import LoginScreen from './components/LoginScreen';
import DelegatesTable, { buildDelegateEmailHref } from './components/DelegatesTable';
import ManuscriptsTable from './components/ManuscriptsTable';
import CheckInScanner from './components/CheckInScanner';
import AuditLogPanel from './components/AuditLogPanel';
import DetailDrawer from './components/DetailDrawer';
import { RESEARCH_TRACKS } from './utils/constants';
import { downloadCsv } from './utils/csvExport';
import {
  appendAuditLog,
  checkSession,
  fetchAuditLog,
  fetchCloudDelegates,
  fetchCloudSubmissions,
  logoutAdmin,
  patchDelegateRecord,
  patchSubmissionStatus,
} from './utils/apiClient';
import type { AdminUser, AuditLogEntry, ReviewStatus, StoredDelegate, StoredSubmission } from './types';

function parseFeeNumeric(feeAmount: string): number {
  const digits = feeAmount.replace(/[^0-9]/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

function buildManuscriptCsvRows(rows: StoredSubmission[]) {
  return rows.map((s) => [
    s.trackingId,
    s.paperTitle,
    s.trackTitle,
    s.authorName,
    s.email,
    s.institution || 'N/A',
    s.reviewStatus || 'Submitted',
    s.submittedAt,
  ]);
}

function buildDelegateCsvRows(rows: StoredDelegate[]) {
  return rows.map((d) => [
    d.delegateId,
    d.fullName,
    d.category,
    parseFeeNumeric(d.feeAmount),
    d.presentationType,
    d.email,
    d.paymentMode,
    d.utrNumber || 'N/A',
    d.utrVerified ? 'Verified' : 'Pending Check',
    d.checkedInDay1 ? 'Yes' : 'No',
    d.checkedInDay2 ? 'Yes' : 'No',
    d.registeredAt,
  ]);
}

const MANUSCRIPT_CSV_HEADERS = [
  'Tracking ID',
  'Title',
  'Track',
  'Author',
  'Email',
  'Institution',
  'Status',
  'Submitted At',
];

const DELEGATE_CSV_HEADERS = [
  'Delegate ID',
  'Full Name',
  'Category',
  'Tariff (INR)',
  'Role',
  'Email',
  'Payment Mode',
  'UTR / Ref Number',
  'Finance Verified',
  'Day 1',
  'Day 2',
  'Registered At',
];

export default function App() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [activeTab, setActiveTab] = useState<'delegates' | 'submissions' | 'checkin'>('delegates');

  const [delegates, setDelegates] = useState<StoredDelegate[]>([]);
  const [submissions, setSubmissions] = useState<StoredSubmission[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditLogEntry[]>([]);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [verifiedBanner, setVerifiedBanner] = useState<StoredDelegate | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [bulkToast, setBulkToast] = useState<{ message: string; isError?: boolean } | null>(null);
  const [detailTarget, setDetailTarget] = useState<{ type: 'submission' | 'delegate'; id: string } | null>(null);

  const logAudit = useCallback(
    (action: string, targetId: string, detail: string, actorOverride?: string) => {
      const entry: AuditLogEntry = {
        id:
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: new Date().toISOString(),
        actor: actorOverride || user?.email || 'admin',
        action,
        targetId,
        detail,
      };
      setAuditEntries((prev) => [entry, ...prev].slice(0, 100));
      appendAuditLog(entry);
    },
    [user?.email]
  );

  const showBulkToast = useCallback((message: string, isError = false) => {
    setBulkToast({ message, isError });
  }, []);

  useEffect(() => {
    if (!bulkToast) return;
    const timer = window.setTimeout(() => setBulkToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [bulkToast]);

  const loadAllData = useCallback(async () => {
    setSyncing(true);
    try {
      const [delRes, subRes, auditRes] = await Promise.all([
        fetchCloudDelegates(),
        fetchCloudSubmissions(),
        fetchAuditLog(),
      ]);
      setCloudSynced(delRes.cloudSynced || subRes.cloudSynced);
      setDelegates(delRes.delegates);
      setSubmissions(subRes.submissions);
      setAuditEntries(auditRes);
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    checkSession().then((u) => {
      setUser(u);
      setCheckingAuth(false);
    });
  }, []);

  useEffect(() => {
    if (user) {
      loadAllData();
    }
  }, [user, loadAllData]);

  const totalRevenue = useMemo(
    () => delegates.reduce((sum, d) => sum + parseFeeNumeric(d.feeAmount), 0),
    [delegates]
  );

  const pendingUtrCount = useMemo(
    () => delegates.filter((d) => !d.utrVerified).length,
    [delegates]
  );

  const trackBreakdown = useMemo(
    () =>
      RESEARCH_TRACKS.map((track) => ({
        code: track.code,
        title: track.title,
        count: submissions.filter(
          (s) => s.trackId === track.id || s.trackTitle.toLowerCase().includes(track.title.toLowerCase())
        ).length,
      })),
    [submissions]
  );

  const handleToggleUtr = async (del: StoredDelegate, current: boolean) => {
    const next = !current;
    const verifiedAt = next
      ? new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
      : undefined;

    setDelegates((prev) =>
      prev.map((d) =>
        d.delegateId === del.delegateId ? { ...d, utrVerified: next, utrVerifiedAt: verifiedAt } : d
      )
    );

    if (next) {
      setVerifiedBanner({ ...del, utrVerified: true, utrVerifiedAt: verifiedAt });
    } else if (verifiedBanner?.delegateId === del.delegateId) {
      setVerifiedBanner(null);
    }

    await patchDelegateRecord(del.delegateId, { utrVerified: next, utrVerifiedAt: verifiedAt });
    logAudit(
      `UTR ${next ? 'verified' : 'unverified'}`,
      del.delegateId,
      `${del.fullName} (${del.utrNumber || del.paymentMode})`
    );
  };

  const handleCycleStatus = async (trackingId: string, current: ReviewStatus) => {
    const next: ReviewStatus =
      current === 'Submitted' ? 'Under Review' : current === 'Under Review' ? 'Accepted' : 'Submitted';

    setSubmissions((prev) =>
      prev.map((s) => (s.trackingId === trackingId ? { ...s, reviewStatus: next } : s))
    );
    await patchSubmissionStatus(trackingId, next);
    logAudit(`Status changed to ${next}`, trackingId, `Previous: ${current}`);
  };

  const handleCheckIn = async (delegateId: string, day: 'day1' | 'day2', value: boolean) => {
    const checkedInAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    const patch = day === 'day1' ? { checkedInDay1: value, checkedInAt } : { checkedInDay2: value, checkedInAt };

    setDelegates((prev) =>
      prev.map((d) => (d.delegateId === delegateId ? { ...d, ...patch } : d))
    );
    await patchDelegateRecord(delegateId, patch);
  };

  const handleTabChange = (tab: 'delegates' | 'submissions' | 'checkin') => {
    setActiveTab(tab);
    setSelectedIds(new Set());
    const url = new URL(window.location.href);
    url.searchParams.delete('filter');
    window.history.replaceState({}, '', url.toString());
  };

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleToggleSelectAll = useCallback((visibleIds: string[]) => {
    setSelectedIds((prev) => {
      const allSelected = visibleIds.length > 0 && visibleIds.every((id) => prev.has(id));
      const next = new Set(prev);
      if (allSelected) {
        for (const id of visibleIds) next.delete(id);
      } else {
        for (const id of visibleIds) next.add(id);
      }
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const handleBulkSubmissionStatus = async (status: ReviewStatus) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBulkProcessing(true);
    try {
      const results = await Promise.allSettled(ids.map((id) => patchSubmissionStatus(id, status)));
      const succeeded = results.filter((r) => r.status === 'fulfilled' && r.value).length;
      showBulkToast(`✓ Updated ${succeeded} of ${ids.length} records`, succeeded === 0);
      logAudit(`Bulk status → ${status} (${succeeded} records)`, 'BULK', `${succeeded}/${ids.length} succeeded`);
      setSelectedIds(new Set());
      await loadAllData();
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkVerifyUtr = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBulkProcessing(true);
    const verifiedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    try {
      const results = await Promise.allSettled(
        ids.map((id) => patchDelegateRecord(id, { utrVerified: true, utrVerifiedAt: verifiedAt }))
      );
      const succeeded = results.filter((r) => r.status === 'fulfilled' && r.value).length;
      showBulkToast(`✓ Updated ${succeeded} of ${ids.length} records`, succeeded === 0);
      logAudit(`Bulk UTR verified (${succeeded} records)`, 'BULK', `${succeeded}/${ids.length} succeeded`);
      setSelectedIds(new Set());
      await loadAllData();
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleExportSelectedCsv = () => {
    if (activeTab === 'submissions') {
      const chosen = submissions.filter((s) => selectedIds.has(s.trackingId));
      downloadCsv('ETIMS2027_Selected_Manuscripts.csv', MANUSCRIPT_CSV_HEADERS, buildManuscriptCsvRows(chosen));
      logAudit(`Exported Selected Manuscripts CSV (${chosen.length} rows)`, 'CSV', 'Selected rows');
    } else if (activeTab === 'delegates') {
      const chosen = delegates.filter((d) => selectedIds.has(d.delegateId));
      downloadCsv('ETIMS2027_Selected_Delegates.csv', DELEGATE_CSV_HEADERS, buildDelegateCsvRows(chosen));
      logAudit(`Exported Selected Delegates CSV (${chosen.length} rows)`, 'CSV', 'Selected rows');
    }
  };

  const handleManualRefresh = async () => {
    await loadAllData();
    logAudit('Cloud data refreshed', 'SYNC', `${delegates.length} delegates, ${submissions.length} manuscripts`);
  };

  const handleLogout = async () => {
    logAudit('Sign out', user?.email || 'admin', 'Secretariat session ended');
    await logoutAdmin();
    setUser(null);
  };

  const detailRecord = useMemo(() => {
    if (!detailTarget) return null;
    if (detailTarget.type === 'submission') {
      return submissions.find((s) => s.trackingId === detailTarget.id) || null;
    }
    return delegates.find((d) => d.delegateId === detailTarget.id) || null;
  }, [detailTarget, submissions, delegates]);

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-xs font-mono text-[#7B1123]">
        Verifying Secretariat session...
      </div>
    );
  }

  if (!user) {
    return (
      <LoginScreen
        onSuccess={(u) => {
          setUser(u);
          logAudit('Sign in', u.email, 'Secretariat session started', u.email);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917] py-8 sm:py-10 pb-24 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-7">
        {/* Header */}
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E7E0D6] pb-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#7B1123]/10 border border-[#7B1123]/25 px-3 py-1 text-[11px] font-mono font-bold text-[#7B1123]">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>ETIMS 2027 &bull; Standalone Admin Portal</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#E7E0D6] px-2.5 py-0.5 text-[10px] font-mono font-bold text-[#57534E]">
                <span className={`h-2 w-2 rounded-full ${cloudSynced ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                <span>{cloudSynced ? 'Upstash Cloud Connected' : 'KV Env Not Configured'}</span>
              </span>
            </div>
            <h1 className="font-heading text-2xl sm:text-3xl font-black text-[#1C1917]">
              Organizing Committee <span className="text-[#7B1123]">Secretariat &amp; Finance Desk</span>
            </h1>
            <p className="mt-1 text-xs text-[#57534E]">
              Signed in as <strong className="text-[#1C1917]">{user.email}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white hover:border-[#7B1123] px-3.5 py-2 text-xs font-bold text-[#1C1917] cursor-pointer shadow-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Syncing...' : 'Refresh Cloud'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                downloadCsv('ETIMS2027_Manuscripts_Export.csv', MANUSCRIPT_CSV_HEADERS, buildManuscriptCsvRows(submissions));
                logAudit(`Exported Manuscripts CSV (${submissions.length} rows)`, 'CSV', 'Full dataset');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7B1123] hover:bg-[#5C1324] px-3.5 py-2 text-xs font-bold text-white cursor-pointer shadow-sm"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#F3D993]" />
              <span>Manuscripts CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                downloadCsv('ETIMS2027_Delegates_Finance_Export.csv', DELEGATE_CSV_HEADERS, buildDelegateCsvRows(delegates));
                logAudit(`Exported Finance CSV (${delegates.length} rows)`, 'CSV', 'Full dataset');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#7B1123] bg-white hover:bg-[#7B1123] hover:text-white px-3.5 py-2 text-xs font-bold text-[#7B1123] cursor-pointer transition-colors"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Finance CSV</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white hover:border-red-300 hover:text-red-700 px-3.5 py-2 text-xs font-bold text-[#57534E] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-[#7B1123] mb-2">
              <span className="text-[11px] font-mono font-bold uppercase">Manuscripts</span>
              <FileText className="h-4 w-4" />
            </div>
            <span className="font-heading text-3xl font-black text-[#1C1917] block">
              {submissions.length}
            </span>
          </div>
          <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-[#BF982E] mb-2">
              <span className="text-[11px] font-mono font-bold uppercase">Delegates</span>
              <Users className="h-4 w-4" />
            </div>
            <span className="font-heading text-3xl font-black text-[#1C1917] block">
              {delegates.length}
            </span>
          </div>
          <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-emerald-700 mb-2">
              <span className="text-[11px] font-mono font-bold uppercase">Est. Collection</span>
              <IndianRupee className="h-4 w-4" />
            </div>
            <span className="font-heading text-3xl font-black text-emerald-700 block">
              ₹ {totalRevenue.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-amber-700 mb-2">
              <span className="text-[11px] font-mono font-bold uppercase">Pending UTR Checks</span>
              <Clock className="h-4 w-4" />
            </div>
            <span className="font-heading text-3xl font-black text-amber-700 block">
              {pendingUtrCount}
            </span>
          </div>
        </div>

        {/* Collapsible Activity Audit Log */}
        <AuditLogPanel entries={auditEntries} />

        {/* Bulk Action Toast */}
        {bulkToast && (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-2xl border p-4 shadow-sm flex items-center justify-between gap-3 text-xs font-bold ${
              bulkToast.isError
                ? 'border-red-300 bg-red-50 text-red-900'
                : 'border-emerald-300 bg-emerald-50 text-emerald-950'
            }`}
          >
            <span>{bulkToast.message}</span>
            <button
              type="button"
              onClick={() => setBulkToast(null)}
              aria-label="Dismiss bulk status notification"
              className="rounded-lg p-1 hover:bg-black/5 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* UTR Verification Notification Toast */}
        {verifiedBanner && (
          <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <BellRing className="h-4 w-4" />
              </div>
              <div className="text-xs">
                <p className="font-bold text-emerald-950">
                  UTR Verified for {verifiedBanner.fullName} ({verifiedBanner.delegateId})
                </p>
                <p className="text-emerald-800">Saved to cloud database. Send confirmation email below.</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={buildDelegateEmailHref(verifiedBanner, true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-bold text-white"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Email Verified Pass</span>
              </a>
              <button
                type="button"
                onClick={() => setVerifiedBanner(null)}
                className="rounded-lg p-1.5 text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                aria-label="Dismiss"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Track Breakdown Strip */}
        <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs space-y-3">
          <h2 className="font-heading text-base font-bold text-[#1C1917]">
            Track-Wise Submission Distribution (T1–T8)
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            {trackBreakdown.map((tb) => (
              <div key={tb.code} className="rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-3 text-center">
                <span className="text-[10px] font-mono font-bold text-[#7B1123] block">{tb.code}</span>
                <span className="font-heading text-xl font-black text-[#1C1917] block my-0.5">{tb.count}</span>
                <span className="text-[10px] text-[#57534E] line-clamp-1" title={tb.title}>
                  {tb.title}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Workspace Switcher & Table */}
        <div className="rounded-3xl border border-[#E7E0D6] bg-white shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-[#E7E0D6] bg-[#FAF8F5] px-5 py-3.5">
            <button
              type="button"
              onClick={() => handleTabChange('delegates')}
              className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer transition-all ${
                activeTab === 'delegates'
                  ? 'bg-[#7B1123] text-white shadow-xs'
                  : 'bg-white border border-[#E7E0D6] text-[#57534E]'
              }`}
            >
              Delegates &amp; Finance ({delegates.length})
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('submissions')}
              className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer transition-all ${
                activeTab === 'submissions'
                  ? 'bg-[#7B1123] text-white shadow-xs'
                  : 'bg-white border border-[#E7E0D6] text-[#57534E]'
              }`}
            >
              Manuscripts ({submissions.length})
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('checkin')}
              className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer transition-all ${
                activeTab === 'checkin'
                  ? 'bg-[#7B1123] text-white shadow-xs'
                  : 'bg-white border border-[#E7E0D6] text-[#57534E]'
              }`}
            >
              Event-Day QR Check-In
            </button>
          </div>

          {activeTab === 'delegates' && (
            <DelegatesTable
              delegates={delegates}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onToggleSelectAll={handleToggleSelectAll}
              onClearSelection={clearSelection}
              onToggleUtr={handleToggleUtr}
              onSelectRow={(del) => setDetailTarget({ type: 'delegate', id: del.delegateId })}
            />
          )}
          {activeTab === 'submissions' && (
            <ManuscriptsTable
              submissions={submissions}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onToggleSelectAll={handleToggleSelectAll}
              onClearSelection={clearSelection}
              onCycleStatus={handleCycleStatus}
              onSelectRow={(sub) => setDetailTarget({ type: 'submission', id: sub.trackingId })}
            />
          )}
          {activeTab === 'checkin' && (
            <CheckInScanner delegates={delegates} onCheckIn={handleCheckIn} />
          )}
        </div>
      </div>

      {/* Fixed Bottom Bulk Action Bar */}
      {selectedIds.size > 0 && activeTab !== 'checkin' && (
        <div className="fixed bottom-0 inset-x-0 z-40 flex justify-center pointer-events-none sm:px-4">
          <div
            role="region"
            aria-label="Bulk actions"
            className="pointer-events-auto w-full sm:w-auto sm:min-w-[560px] max-w-4xl bg-[#7B1123] text-white rounded-t-2xl shadow-xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 animate-slide-up"
          >
            <div className="flex items-center gap-3 text-xs">
              <span className="font-mono font-bold">{selectedIds.size} selected</span>
              <button
                type="button"
                onClick={clearSelection}
                disabled={bulkProcessing}
                className="underline text-[#F3D993] hover:text-white cursor-pointer disabled:opacity-50"
              >
                Clear selection
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeTab === 'submissions' && (
                <>
                  <button
                    type="button"
                    disabled={bulkProcessing}
                    onClick={() => handleBulkSubmissionStatus('Under Review')}
                    className="rounded-xl bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    Mark Under Review
                  </button>
                  <button
                    type="button"
                    disabled={bulkProcessing}
                    onClick={() => handleBulkSubmissionStatus('Accepted')}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    Accept Selected
                  </button>
                </>
              )}
              {activeTab === 'delegates' && (
                <button
                  type="button"
                  disabled={bulkProcessing}
                  onClick={handleBulkVerifyUtr}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  Verify UTR Selected
                </button>
              )}
              <button
                type="button"
                disabled={bulkProcessing}
                onClick={handleExportSelectedCsv}
                className="rounded-xl bg-[#BF982E] hover:bg-[#a98524] px-3 py-1.5 text-xs font-bold text-[#1C1917] cursor-pointer disabled:opacity-50"
              >
                Export Selected CSV
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-out Record Detail Drawer */}
      <DetailDrawer
        record={detailRecord}
        type={detailTarget?.type || null}
        onClose={() => setDetailTarget(null)}
        onCycleStatus={handleCycleStatus}
        onToggleUtr={handleToggleUtr}
      />
    </div>
  );
}
