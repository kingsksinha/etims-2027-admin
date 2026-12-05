import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import LoginScreen from './components/LoginScreen';
import DelegatesTable, { buildDelegateEmailHref } from './components/DelegatesTable';
import ManuscriptsTable from './components/ManuscriptsTable';
import CheckInScanner from './components/CheckInScanner';
import SiteCmsEditor from './components/SiteCmsEditor';
import AuditLogPanel from './components/AuditLogPanel';
import DetailDrawer from './components/DetailDrawer';
import RevenueAnalytics from './components/RevenueAnalytics';
import SessionTimeoutGuard from './components/SessionTimeoutGuard';
import KvUsageBadge from './components/KvUsageBadge';
import { useToast } from './context/ToastContext';
import { getSessionUsageStats, onServiceUnavailable, type SessionUsageStats } from './utils/apiGuard';
import { detectDuplicateUtrs, normalizeUtr } from './utils/utrDedup';
import { RESEARCH_TRACKS } from './utils/constants';
import { downloadCsv } from './utils/csvExport';
import {
  appendAuditLog,
  checkSession,
  deleteDelegateRecord,
  deleteSubmissionRecord,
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
    d.emailVerified ? 'Yes' : 'Legacy',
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
  'Email Verified',
  'Payment Mode',
  'UTR / Ref Number',
  'Finance Verified',
  'Day 1',
  'Day 2',
  'Registered At',
];

export default function App() {
  const { addToast } = useToast();
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [activeTab, setActiveTab] = useState<'delegates' | 'submissions' | 'checkin' | 'cms'>('delegates');

  const [delegates, setDelegates] = useState<StoredDelegate[]>([]);
  const [submissions, setSubmissions] = useState<StoredSubmission[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditLogEntry[]>([]);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [verifiedBanner, setVerifiedBanner] = useState<StoredDelegate | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [dupVerifyConfirmCount, setDupVerifyConfirmCount] = useState<number | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    type: 'delegate' | 'submission';
    ids: string[];
    label: string;
  } | null>(null);
  const [detailTarget, setDetailTarget] = useState<{ type: 'submission' | 'delegate'; id: string } | null>(null);
  const [usageStats, setUsageStats] = useState<SessionUsageStats>(() => getSessionUsageStats());
  const flaggedUtrsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    onServiceUnavailable((msg) => addToast(msg, 'error'));
    return () => onServiceUnavailable(null);
  }, [addToast]);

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
      setUsageStats(getSessionUsageStats());
    },
    [user?.email]
  );

  const isReviewer = user?.role === 'reviewer';

  const loadAllData = useCallback(async () => {
    setSyncing(true);
    try {
      if (isReviewer) {
        const [subRes, auditRes] = await Promise.all([
          fetchCloudSubmissions(),
          fetchAuditLog(),
        ]);
        setCloudSynced(subRes.cloudSynced);
        setDelegates([]);
        setSubmissions(subRes.submissions);
        setAuditEntries(auditRes);
        setUsageStats(getSessionUsageStats());
        return {
          ok: true,
          delegatesCount: 0,
          submissionsCount: subRes.submissions.length,
        };
      }

      const [delRes, auditRes] = await Promise.all([
        fetchCloudDelegates(),
        fetchAuditLog(),
      ]);
      setCloudSynced(delRes.cloudSynced);
      setDelegates(delRes.delegates);
      setSubmissions([]);
      setAuditEntries(auditRes);
      setUsageStats(getSessionUsageStats());
      return {
        ok: true,
        delegatesCount: delRes.delegates.length,
        submissionsCount: 0,
      };
    } catch {
      setUsageStats(getSessionUsageStats());
      return { ok: false, delegatesCount: 0, submissionsCount: 0 };
    } finally {
      setSyncing(false);
    }
  }, [isReviewer]);

  useEffect(() => {
    checkSession().then((u) => {
      setUser(u);
      if (u?.role === 'reviewer') {
        setActiveTab('submissions');
      }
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

  const duplicateUtrMap = useMemo(() => detectDuplicateUtrs(delegates), [delegates]);

  useEffect(() => {
    for (const [utr, ids] of duplicateUtrMap.entries()) {
      const sig = `${utr}:${ids.join(',')}`;
      if (!flaggedUtrsRef.current.has(sig)) {
        flaggedUtrsRef.current.add(sig);
        logAudit('duplicate_utr_flagged', utr, `UTR ${utr} flagged for ${ids.join(', ')}`);
      }
    }
  }, [duplicateUtrMap, logAudit]);

  const handleToggleUtr = async (del: StoredDelegate, current: boolean) => {
    const prevDelegates = structuredClone(delegates);
    const prevBanner = verifiedBanner ? structuredClone(verifiedBanner) : null;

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

    try {
      const ok = await patchDelegateRecord(del.delegateId, { utrVerified: next, utrVerifiedAt: verifiedAt });
      if (!ok) throw new Error('Server rejected UTR update');
      addToast(
        next ? `UTR verified for ${del.fullName}` : `UTR marked pending for ${del.fullName}`,
        'success'
      );
      logAudit(
        `UTR ${next ? 'verified' : 'unverified'}`,
        del.delegateId,
        `${del.fullName} (${del.utrNumber || del.paymentMode})`
      );
    } catch {
      setDelegates(prevDelegates);
      setVerifiedBanner(prevBanner);
      addToast(`Failed to update UTR for ${del.fullName}. Changes rolled back.`, 'error');
    }
  };

  const handleSetSubmissionStatus = async (trackingId: string, next: ReviewStatus) => {
    const existing = submissions.find((s) => s.trackingId === trackingId);
    const current: ReviewStatus = existing?.reviewStatus || 'Submitted';
    if (current === next) return;

    const prevSubmissions = structuredClone(submissions);
    setSubmissions((prev) =>
      prev.map((s) => (s.trackingId === trackingId ? { ...s, reviewStatus: next } : s))
    );

    try {
      const ok = await patchSubmissionStatus(trackingId, next);
      if (!ok) throw new Error('Server rejected status update');
      addToast(`Manuscript ${trackingId} marked ${next}`, 'success');
      logAudit(`Status changed to ${next}`, trackingId, `Previous: ${current}`);
    } catch {
      setSubmissions(prevSubmissions);
      addToast(`Failed to update status for ${trackingId}. Changes rolled back.`, 'error');
    }
  };

  const handleCycleStatus = async (trackingId: string, current: ReviewStatus) => {
    const next: ReviewStatus =
      current === 'Submitted' ? 'Under Review' : current === 'Under Review' ? 'Accepted' : 'Submitted';
    await handleSetSubmissionStatus(trackingId, next);
  };

  const handleCheckIn = async (delegateId: string, day: 'day1' | 'day2', value: boolean) => {
    const prevDelegates = structuredClone(delegates);
    const checkedInAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    const patch = day === 'day1' ? { checkedInDay1: value, checkedInAt } : { checkedInDay2: value, checkedInAt };

    setDelegates((prev) =>
      prev.map((d) => (d.delegateId === delegateId ? { ...d, ...patch } : d))
    );
    try {
      const ok = await patchDelegateRecord(delegateId, patch);
      if (!ok) throw new Error('Check-in failed');
      addToast(`${day === 'day1' ? 'Day 1' : 'Day 2'} check-in updated for ${delegateId}`, 'success');
    } catch {
      setDelegates(prevDelegates);
      addToast(`Failed to update check-in for ${delegateId}. Rolled back.`, 'error');
    }
  };

  const handleTabChange = (tab: 'delegates' | 'submissions' | 'checkin' | 'cms') => {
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
    const prevSubmissions = structuredClone(submissions);
    const idSet = new Set(ids);

    setSubmissions((prev) =>
      prev.map((s) => (idSet.has(s.trackingId) ? { ...s, reviewStatus: status } : s))
    );
    setBulkProcessing(true);

    try {
      const results = await Promise.allSettled(ids.map((id) => patchSubmissionStatus(id, status)));
      const succeededIds = new Set<string>();
      results.forEach((r, idx) => {
        if (r.status === 'fulfilled' && r.value) succeededIds.add(ids[idx]);
      });

      if (succeededIds.size === 0) {
        setSubmissions(prevSubmissions);
        addToast(`Failed to update ${ids.length} manuscripts. Rolled back.`, 'error');
      } else {
        if (succeededIds.size < ids.length) {
          setSubmissions((prev) =>
            prev.map((s) =>
              idSet.has(s.trackingId) && !succeededIds.has(s.trackingId)
                ? prevSubmissions.find((orig) => orig.trackingId === s.trackingId) || s
                : s
            )
          );
          addToast(`✓ Updated ${succeededIds.size} of ${ids.length} records (partial failure)`, 'info');
        } else {
          addToast(`✓ Updated ${succeededIds.size} of ${ids.length} records`, 'success');
        }
        logAudit(`Bulk status → ${status} (${succeededIds.size} records)`, 'BULK', `${succeededIds.size}/${ids.length} succeeded`);
        setSelectedIds(new Set());
        await loadAllData();
      }
    } finally {
      setBulkProcessing(false);
    }
  };

  const executeBulkVerifyUtr = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    const prevDelegates = structuredClone(delegates);
    const idSet = new Set(ids);
    const verifiedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

    setDelegates((prev) =>
      prev.map((d) => (idSet.has(d.delegateId) ? { ...d, utrVerified: true, utrVerifiedAt: verifiedAt } : d))
    );
    setBulkProcessing(true);

    try {
      const results = await Promise.allSettled(
        ids.map((id) => patchDelegateRecord(id, { utrVerified: true, utrVerifiedAt: verifiedAt }))
      );
      const succeededIds = new Set<string>();
      results.forEach((r, idx) => {
        if (r.status === 'fulfilled' && r.value) succeededIds.add(ids[idx]);
      });

      if (succeededIds.size === 0) {
        setDelegates(prevDelegates);
        addToast(`Failed to verify ${ids.length} delegates. Rolled back.`, 'error');
      } else {
        if (succeededIds.size < ids.length) {
          setDelegates((prev) =>
            prev.map((d) =>
              idSet.has(d.delegateId) && !succeededIds.has(d.delegateId)
                ? prevDelegates.find((orig) => orig.delegateId === d.delegateId) || d
                : d
            )
          );
          addToast(`✓ Updated ${succeededIds.size} of ${ids.length} records (partial failure)`, 'info');
        } else {
          addToast(`✓ Updated ${succeededIds.size} of ${ids.length} records`, 'success');
        }
        logAudit(`Bulk UTR verified (${succeededIds.size} records)`, 'BULK', `${succeededIds.size}/${ids.length} succeeded`);
        setSelectedIds(new Set());
        await loadAllData();
      }
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkVerifyUtr = () => {
    const selectedDelegates = delegates.filter((d) => selectedIds.has(d.delegateId));
    const dupCount = selectedDelegates.filter((d) => {
      const key = normalizeUtr(d.utrNumber);
      return key ? (duplicateUtrMap.get(key)?.length || 0) > 1 : false;
    }).length;

    if (dupCount > 0) {
      setDupVerifyConfirmCount(dupCount);
      return;
    }
    executeBulkVerifyUtr();
  };

  const handleExportSelectedCsv = () => {
    if (activeTab === 'submissions') {
      const chosen = submissions.filter((s) => selectedIds.has(s.trackingId));
      downloadCsv('ETIMS2027_Selected_Manuscripts.csv', MANUSCRIPT_CSV_HEADERS, buildManuscriptCsvRows(chosen));
      addToast(`Exported ${chosen.length} selected manuscripts`, 'info');
      logAudit(`Exported Selected Manuscripts CSV (${chosen.length} rows)`, 'CSV', 'Selected rows');
    } else if (activeTab === 'delegates') {
      const chosen = delegates.filter((d) => selectedIds.has(d.delegateId));
      downloadCsv('ETIMS2027_Selected_Delegates.csv', DELEGATE_CSV_HEADERS, buildDelegateCsvRows(chosen));
      addToast(`Exported ${chosen.length} selected delegates`, 'info');
      logAudit(`Exported Selected Delegates CSV (${chosen.length} rows)`, 'CSV', 'Selected rows');
    }
  };

  const executeDelete = async () => {
    if (!deleteConfirm) return;
    const { type, ids } = deleteConfirm;
    setDeleteConfirm(null);
    const idSet = new Set(ids);

    if (type === 'delegate') {
      const prevDelegates = structuredClone(delegates);
      setDelegates((prev) => prev.filter((d) => !idSet.has(d.delegateId)));
      if (detailTarget?.type === 'delegate' && idSet.has(detailTarget.id)) {
        setDetailTarget(null);
      }
      setBulkProcessing(true);
      try {
        const results = await Promise.allSettled(ids.map((id) => deleteDelegateRecord(id)));
        const succeededIds = new Set<string>();
        results.forEach((r, idx) => {
          if (r.status === 'fulfilled' && r.value) succeededIds.add(ids[idx]);
        });
        if (succeededIds.size === 0) {
          setDelegates(prevDelegates);
          addToast('Failed to delete delegate record(s). Rolled back.', 'error');
        } else {
          if (succeededIds.size < ids.length) {
            setDelegates(prevDelegates.filter((d) => !succeededIds.has(d.delegateId)));
          }
          setSelectedIds((prev) => {
            const next = new Set(prev);
            for (const id of succeededIds) next.delete(id);
            return next;
          });
          addToast(`Deleted ${succeededIds.size} of ${ids.length} delegate record(s)`, 'success');
          logAudit(`Deleted ${succeededIds.size} delegate(s)`, ids.join(', '), 'Removed from cloud KV');
        }
      } finally {
        setBulkProcessing(false);
      }
    } else {
      const prevSubmissions = structuredClone(submissions);
      setSubmissions((prev) => prev.filter((s) => !idSet.has(s.trackingId)));
      if (detailTarget?.type === 'submission' && idSet.has(detailTarget.id)) {
        setDetailTarget(null);
      }
      setBulkProcessing(true);
      try {
        const results = await Promise.allSettled(ids.map((id) => deleteSubmissionRecord(id)));
        const succeededIds = new Set<string>();
        results.forEach((r, idx) => {
          if (r.status === 'fulfilled' && r.value) succeededIds.add(ids[idx]);
        });
        if (succeededIds.size === 0) {
          setSubmissions(prevSubmissions);
          addToast('Failed to delete manuscript record(s). Rolled back.', 'error');
        } else {
          if (succeededIds.size < ids.length) {
            setSubmissions(prevSubmissions.filter((s) => !succeededIds.has(s.trackingId)));
          }
          setSelectedIds((prev) => {
            const next = new Set(prev);
            for (const id of succeededIds) next.delete(id);
            return next;
          });
          addToast(`Deleted ${succeededIds.size} of ${ids.length} manuscript(s)`, 'success');
          logAudit(`Deleted ${succeededIds.size} manuscript(s)`, ids.join(', '), 'Removed from cloud KV');
        }
      } finally {
        setBulkProcessing(false);
      }
    }
  };

  const handleManualRefresh = async () => {
    const res = await loadAllData();
    if (res.ok) {
      addToast('Cloud data refreshed', 'info');
      logAudit('Cloud data refreshed', 'SYNC', `${res.delegatesCount} delegates, ${res.submissionsCount} manuscripts`);
    } else {
      addToast('Failed to refresh cloud data', 'error');
    }
  };

  const handleLogout = () => {
    logAudit('Sign out', user?.email || 'admin', 'Secretariat session ended');
    try {
      sessionStorage.removeItem('etims_admin_locked');
    } catch {
      // ignore
    }
    setDetailTarget(null);
    setSelectedIds(new Set());
    setUser(null);
    logoutAdmin();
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
          setActiveTab(u.role === 'reviewer' ? 'submissions' : 'delegates');
          logAudit('Sign in', u.email, `${u.role === 'reviewer' ? 'Reviewer' : 'Secretariat'} session started`, u.email);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917] py-8 sm:py-10 pb-24 px-4 sm:px-6 lg:px-8">
      <SessionTimeoutGuard userEmail={user.email} />
      <div className="mx-auto max-w-7xl space-y-7">
        {/* Header */}
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E7E0D6] pb-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#7B1123]/10 border border-[#7B1123]/25 px-3 py-1 text-[11px] font-mono font-bold text-[#7B1123]">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>
                  {isReviewer ? 'ETIMS 2027 • TPC Reviewer Desk' : 'ETIMS 2027 • Standalone Admin Portal'}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#E7E0D6] px-2.5 py-0.5 text-[10px] font-mono font-bold text-[#57534E]">
                <span className={`h-2 w-2 rounded-full ${cloudSynced ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                <span>{cloudSynced ? 'Upstash Cloud Connected' : 'KV Env Not Configured'}</span>
              </span>
              <KvUsageBadge stats={usageStats} />
            </div>
            <h1 className="font-heading text-2xl sm:text-3xl font-black text-[#1C1917]">
              {isReviewer ? (
                <>
                  Technical Program Committee <span className="text-[#7B1123]">Manuscript Review Desk</span>
                </>
              ) : (
                <>
                  Organizing Committee <span className="text-[#7B1123]">Secretariat &amp; Finance Desk</span>
                </>
              )}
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
            {isReviewer ? (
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
            ) : (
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
            )}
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
          {isReviewer ? (
            <>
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
                <div className="flex items-center justify-between text-[#7B1123] mb-2">
                  <span className="text-[11px] font-mono font-bold uppercase">Submitted</span>
                  <Clock className="h-4 w-4" />
                </div>
                <span className="font-heading text-3xl font-black text-[#1C1917] block">
                  {submissions.filter((s) => (s.reviewStatus || 'Submitted') === 'Submitted').length}
                </span>
              </div>
              <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between text-amber-700 mb-2">
                  <span className="text-[11px] font-mono font-bold uppercase">Under Review</span>
                  <Clock className="h-4 w-4" />
                </div>
                <span className="font-heading text-3xl font-black text-amber-700 block">
                  {submissions.filter((s) => s.reviewStatus === 'Under Review').length}
                </span>
              </div>
              <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between text-emerald-700 mb-2">
                  <span className="text-[11px] font-mono font-bold uppercase">Accepted</span>
                  <FileText className="h-4 w-4" />
                </div>
                <span className="font-heading text-3xl font-black text-emerald-700 block">
                  {submissions.filter((s) => s.reviewStatus === 'Accepted').length}
                </span>
              </div>
            </>
          ) : (
            <>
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
                  <span className="text-[11px] font-mono font-bold uppercase">Verified UTRs</span>
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <span className="font-heading text-3xl font-black text-emerald-700 block">
                  {delegates.length - pendingUtrCount}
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
            </>
          )}
        </div>

        {/* Revenue Analytics Mini-Dashboard (Admin/Finance only) */}
        {!isReviewer && (
          <RevenueAnalytics
            delegates={delegates}
            submissions={submissions}
            auditEntries={auditEntries}
          />
        )}

        {/* Collapsible Activity Audit Log (Separate KV stream per role) */}
        <AuditLogPanel
          entries={auditEntries}
          title={isReviewer ? 'Reviewer Audit Trail' : 'Activity Audit Trail'}
        />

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

        {/* Track Breakdown Strip (Reviewer only) */}
        {isReviewer && (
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
        )}

        {/* Workspace Switcher & Table */}
        <div className="rounded-3xl border border-[#E7E0D6] bg-white shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-[#E7E0D6] bg-[#FAF8F5] px-5 py-3.5">
            {!isReviewer && (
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
            )}
            {isReviewer && (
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
            )}
            {!isReviewer && (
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
            )}
            {!isReviewer && (
              <button
                type="button"
                onClick={() => handleTabChange('cms')}
                className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer transition-all ${
                  activeTab === 'cms'
                    ? 'bg-[#7B1123] text-white shadow-xs'
                    : 'bg-white border border-[#E7E0D6] text-[#57534E]'
                }`}
              >
                Website CMS
              </button>
            )}
          </div>

          {activeTab === 'delegates' && (
            <DelegatesTable
              delegates={delegates}
              duplicateUtrMap={duplicateUtrMap}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onToggleSelectAll={handleToggleSelectAll}
              onClearSelection={clearSelection}
              onToggleUtr={handleToggleUtr}
              onSelectRow={(del) => setDetailTarget({ type: 'delegate', id: del.delegateId })}
              onDeleteRow={(del) =>
                setDeleteConfirm({
                  type: 'delegate',
                  ids: [del.delegateId],
                  label: `${del.fullName} (${del.delegateId})`,
                })
              }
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
              onDeleteRow={(sub) =>
                setDeleteConfirm({
                  type: 'submission',
                  ids: [sub.trackingId],
                  label: `${sub.paperTitle} (${sub.trackingId})`,
                })
              }
            />
          )}
          {activeTab === 'checkin' && (
            <CheckInScanner delegates={delegates} onCheckIn={handleCheckIn} />
          )}
          {activeTab === 'cms' && (
            <SiteCmsEditor
              onToast={addToast}
              onAuditRefresh={() => {
                void fetchAuditLog().then(setAuditEntries);
              }}
            />
          )}
        </div>
      </div>

      {/* Fixed Bottom Bulk Action Bar */}
      {selectedIds.size > 0 && activeTab !== 'checkin' && activeTab !== 'cms' && (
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
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {bulkProcessing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Mark Under Review'}
                  </button>
                  <button
                    type="button"
                    disabled={bulkProcessing}
                    onClick={() => handleBulkSubmissionStatus('Accepted')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {bulkProcessing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Accept Selected'}
                  </button>
                </>
              )}
              {activeTab === 'delegates' && (
                <button
                  type="button"
                  disabled={bulkProcessing}
                  onClick={handleBulkVerifyUtr}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  {bulkProcessing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Verify UTR Selected'}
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
              <button
                type="button"
                disabled={bulkProcessing}
                onClick={() =>
                  setDeleteConfirm({
                    type: activeTab === 'submissions' ? 'submission' : 'delegate',
                    ids: Array.from(selectedIds),
                    label: `${selectedIds.size} selected ${activeTab === 'submissions' ? 'manuscript(s)' : 'delegate(s)'}`,
                  })
                }
                className="rounded-xl bg-red-600 hover:bg-red-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                Delete Selected
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Duplicate UTR Bulk Verification Confirmation Modal */}
      {dupVerifyConfirmCount !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm duplicate UTR verification"
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-amber-300 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-heading text-base font-bold text-[#1C1917]">
                  Duplicate UTR Warning
                </h3>
                <p className="text-xs text-[#57534E] leading-relaxed">
                  ⚠ {dupVerifyConfirmCount} selected delegates share UTR numbers with other records.
                  Verify anyway?
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDupVerifyConfirmCount(null)}
                className="rounded-xl border border-[#E7E0D6] bg-white hover:bg-[#FAF8F5] px-4 py-2 text-xs font-bold text-[#1C1917] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setDupVerifyConfirmCount(null);
                  executeBulkVerifyUtr();
                }}
                className="rounded-xl bg-[#7B1123] hover:bg-[#5C1324] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Verify All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm record deletion"
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/40 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h3 className="font-heading text-base font-bold text-[#1C1917]">
                  Delete Record{deleteConfirm.ids.length > 1 ? 's' : ''}?
                </h3>
                <p className="text-xs text-[#57534E] leading-relaxed break-words">
                  Permanently remove <strong className="text-[#1C1917]">{deleteConfirm.label}</strong> from
                  the cloud database? This cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="rounded-xl border border-[#E7E0D6] bg-white hover:bg-[#FAF8F5] px-4 py-2 text-xs font-bold text-[#1C1917] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeDelete}
                className="rounded-xl bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Delete Permanently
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
        onSetStatus={handleSetSubmissionStatus}
        onToggleUtr={handleToggleUtr}
        onDelete={(type, id, label) => setDeleteConfirm({ type, ids: [id], label })}
      />
    </div>
  );
}
