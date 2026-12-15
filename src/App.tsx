import CertificateRegistry from './components/CertificateRegistry';
import FinanceLedger from './components/FinanceLedger';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  BellRing,
  Mail,
  X,
  Loader2,
  AlertTriangle,
  Printer,
} from 'lucide-react';
import LoginScreen from './components/LoginScreen';
import DashboardLayout, { type DashboardView } from './components/DashboardLayout';
import DashboardOverview from './components/DashboardOverview';
import DelegatesTable from './components/DelegatesTable';
import ManuscriptsTable from './components/ManuscriptsTable';
import CheckInScanner from './components/CheckInScanner';
import SiteCmsEditor, { resolvePortalState, type SiteConfigData } from './components/SiteCmsEditor';
import FacultyAccessPanel from './components/FacultyAccessPanel';
import BroadcastPanel from './components/BroadcastPanel';
import AuditLogPanel from './components/AuditLogPanel';
import EmailDeliveryPanel from './components/EmailDeliveryPanel';
import DetailDrawer from './components/DetailDrawer';
import SessionTimeoutGuard from './components/SessionTimeoutGuard';
import { useToast } from './context/ToastContext';
import { printDelegateIdCard } from './utils/printPass';
import { guardedFetch, getSessionUsageStats, onServiceUnavailable, type SessionUsageStats } from './utils/apiGuard';
import { detectDuplicateUtrs, normalizeUtr } from './utils/utrDedup';
import { RESEARCH_TRACKS } from './utils/constants';
import { exportDelegatesExcel, exportManuscriptsExcel, parseFeeNumeric } from './utils/etimsWorkbooks';
import { buildZipBlob } from './utils/zipBuilder';
import {
  appendAuditLog,
  bulkImportSimilarityScores,
  checkSession,
  deleteDelegateRecord,
  deleteSubmissionRecord,
  fetchAuditLog,
  fetchCloudDelegates,
  fetchCloudSubmissions,
  fetchEmailLogs,
  logoutAdmin,
  patchDelegateRecord,
  patchSubmissionSimilarity,
  patchSubmissionStatus,
  sendDelegatePassEmail,
} from './utils/apiClient';
import type {
  AdminUser,
  AuditLogEntry,
  EmailDeliveryLogEntry,
  EmailLogCounts,
  ReviewStatus,
  StoredDelegate,
  StoredSubmission,
} from './types';

const VALID_VIEWS: DashboardView[] = [
  'overview',
  'delegates',
  'submissions',
  'checkin',
  'certificates',
  'cms',
  'broadcast',
  'faculty',
  'audit',
];

function getInitialViewFromUrl(): DashboardView {
  try {
    const raw = new URLSearchParams(window.location.search).get('view') as DashboardView | null;
    return raw && VALID_VIEWS.includes(raw) ? raw : 'overview';
  } catch {
    return 'overview';
  }
}

function getAllowedViewsForUser(u: AdminUser | null): DashboardView[] {
  if (!u) return ['overview'];
  if (u.isSuperAdmin || u.email.toLowerCase() === 'admin@nsiterp.in') {
    return ['overview', 'delegates', 'submissions', 'checkin', 'certificates', 'cms', 'broadcast', 'faculty', 'audit'];
  }
  if (Array.isArray(u.permissions) && u.permissions.length > 0) {
    const filtered = u.permissions.filter(
      (p): p is DashboardView => VALID_VIEWS.includes(p as DashboardView) && p !== 'faculty' && p !== 'certificates'
    );
    if (!filtered.includes('overview')) filtered.unshift('overview');
    return Array.from(new Set(filtered));
  }
  return u.role === 'reviewer'
    ? ['overview', 'submissions', 'audit']
    : ['overview', 'delegates', 'checkin', 'cms', 'broadcast', 'audit'];
}

function sanitizeViewForUser(view: DashboardView, allowed: DashboardView[]): DashboardView {
  return allowed.includes(view) ? view : 'overview';
}

export default function App() {
  const { addToast } = useToast();
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [activeView, setActiveView] = useState<DashboardView>(() => getInitialViewFromUrl());
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [cmsUpdatedAt, setCmsUpdatedAt] = useState<string | null>(null);
  const [cmsConfig, setCmsConfig] = useState<Partial<SiteConfigData> | null>(null);

  const [delegates, setDelegates] = useState<StoredDelegate[]>([]);
  const [submissions, setSubmissions] = useState<StoredSubmission[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditLogEntry[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailDeliveryLogEntry[]>([]);
  const [emailCounts, setEmailCounts] = useState<EmailLogCounts>({ total: 0, sent: 0, failed: 0, bounced: 0 });
  const [emailLogsLoading, setEmailLogsLoading] = useState(false);
  const [auditSubTab, setAuditSubTab] = useState<'activity' | 'email'>('activity');
  const [cloudSynced, setCloudSynced] = useState(false);
  const [issuing,setIssuing]=useState(false);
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

  const isSuperAdmin = Boolean(user?.isSuperAdmin) || user?.email?.toLowerCase() === 'admin@nsiterp.in';
  const isReviewer = user?.role === 'reviewer';
  const allowedViews = useMemo(() => getAllowedViewsForUser(user), [user]);

  const loadAllData = useCallback(async () => {
    setSyncing(true);
    try {
      const canDelegates = allowedViews.includes('delegates') || allowedViews.includes('checkin');
      const canSubmissions = allowedViews.includes('submissions');
      const canCms = allowedViews.includes('cms');
      const canEmailLogs = allowedViews.includes('audit') || allowedViews.includes('delegates');

      const [delRes, subRes, auditRes, cmsRes, emailRes] = await Promise.all([
        canDelegates ? fetchCloudDelegates() : Promise.resolve(null),
        canSubmissions ? fetchCloudSubmissions() : Promise.resolve(null),
        fetchAuditLog(),
        canCms
          ? guardedFetch('/api/site-config').then((r) => (r.ok ? r.json() : null)).catch(() => null)
          : Promise.resolve(null),
        canEmailLogs ? fetchEmailLogs() : Promise.resolve(null),
      ]);

      setCloudSynced(Boolean(delRes?.cloudSynced ?? subRes?.cloudSynced));
      setDelegates(delRes?.delegates || []);
      setSubmissions(subRes?.submissions || []);
      setAuditEntries(auditRes);
      if (emailRes) {
        setEmailLogs(emailRes.logs);
        setEmailCounts(emailRes.counts);
      }
      setCmsUpdatedAt(cmsRes?.config?.updatedAt || null);
      setCmsConfig(cmsRes?.config || null);
      setLastSyncedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
      setUsageStats(getSessionUsageStats());
      return {
        ok: true,
        delegatesCount: delRes?.delegates.length || 0,
        submissionsCount: subRes?.submissions.length || 0,
      };
    } catch {
      setUsageStats(getSessionUsageStats());
      return { ok: false, delegatesCount: 0, submissionsCount: 0 };
    } finally {
      setSyncing(false);
    }
  }, [allowedViews]);

  useEffect(() => {
    let hasTabSession = false;
    try {
      hasTabSession = sessionStorage.getItem('etims_admin_tab_active') === '1';
    } catch {
      hasTabSession = false;
    }

    if (!hasTabSession) {
      void logoutAdmin().finally(() => {
        setUser(null);
        setCheckingAuth(false);
      });
      return;
    }

    checkSession().then((u) => {
      setUser(u);
      if (u) {
        const allowed = getAllowedViewsForUser(u);
        setActiveView(sanitizeViewForUser(getInitialViewFromUrl(), allowed));
      } else {
        try {
          sessionStorage.removeItem('etims_admin_tab_active');
        } catch {
          // ignore
        }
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
    () => delegates.reduce((sum, d) => sum + (d.utrVerified ? parseFeeNumeric(d.feeAmount) : 0), 0),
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
      const ok = await patchDelegateRecord(del.delegateId, { paymentVersion: del.paymentVersion, utrVerified: next, utrVerifiedAt: verifiedAt });
      if (!ok) throw new Error('Server rejected UTR update');
      await loadAllData();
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

  const savingStages = useRef(new Set<string>());
  const handleSetSubmissionStatus = async (trackingId: string, next: ReviewStatus) => {
    const existing = submissions.find((s) => s.trackingId === trackingId);
    const current: ReviewStatus = existing?.reviewStatus || 'Submitted';
    if (current === next) return;
    if (bulkProcessing || savingStages.current.has(trackingId)) {
      addToast('Wait for the current review update to finish.', 'info');
      return;
    }
    savingStages.current.add(trackingId);
    setSubmissions((prev) =>
      prev.map((s) => (s.trackingId === trackingId ? { ...s, reviewStatus: next } : s))
    );

    try {
      const mail = await patchSubmissionStatus(trackingId, next);
      const feedback = { sent: 'Author emailed', failed: 'Email failed. Check email logs.',
        unchanged: 'Already at this stage. No email sent.', unknown: 'Email delivery unconfirmed' };
      addToast(`${trackingId} · ${next} · ${feedback[mail]}`, mail === 'failed' ? 'error' : mail === 'sent' ? 'success' : 'info');
      logAudit(`Status changed to ${next}`, trackingId, `Previous: ${current}`);
    } catch {
      setSubmissions(prev => prev.map(s => s.trackingId === trackingId ? { ...s, reviewStatus: current } : s));
      addToast(`Could not confirm the update for ${trackingId}. Sync to check its status.`, 'error');
    } finally {
      savingStages.current.delete(trackingId);
    }
  };

  const handleCycleStatus = async (trackingId: string, current: ReviewStatus) => {
    const next: ReviewStatus =
      current === 'Submitted'
        ? 'Plagiarism Check'
        : current === 'Plagiarism Check'
        ? 'Under Review'
        : current === 'Under Review'
        ? 'Accepted'
        : 'Submitted';
    await handleSetSubmissionStatus(trackingId, next);
  };

  const handleSaveSimilarity = async (
    trackingId: string,
    similarityScore: number,
    autoAdvance: boolean
  ) => {
    const res = await patchSubmissionSimilarity(trackingId, similarityScore, autoAdvance);
    if (!res.ok) {
      addToast(`Failed to save similarity % for ${trackingId}`, 'error');
      return;
    }
    setSubmissions((prev) =>
      prev.map((s) =>
        s.trackingId === trackingId
          ? {
              ...s,
              similarityScore: res.submission?.similarityScore ?? similarityScore,
              plagiarismCheckedAt: res.submission?.plagiarismCheckedAt,
              ...(res.submission?.reviewStatus ? { reviewStatus: res.submission.reviewStatus } : {}),
            }
          : s
      )
    );
    addToast(
      `${trackingId}: ${similarityScore}% (${similarityScore <= 15 ? 'Passed ≤15%' : 'High Match >15%'})${
        res.plagiarismEmailSent ? ' • Author emailed' : ''
      }`,
      similarityScore <= 15 ? 'success' : 'error'
    );
    logAudit(
      `Similarity recorded (${similarityScore}%)`,
      trackingId,
      `${similarityScore <= 15 ? 'Passed (≤15%)' : 'High match (>15%)'}${
        res.plagiarismEmailSent ? ' • Result emailed to author' : ''
      }`
    );
  };

  const handleBulkImportSimilarity = async (
    entries: Array<{ trackingId: string; similarityScore: number }>,
    autoAdvance: boolean
  ) => {
    const res = await bulkImportSimilarityScores(entries, autoAdvance);
    if (!res.ok) {
      addToast(res.message || 'Failed to import similarity scores', 'error');
      return;
    }
    if (res.submissions) {
      setSubmissions(res.submissions);
    } else {
      await loadAllData();
    }
    addToast(
      `Updated ${res.updatedCount} score(s)${
        res.advancedCount > 0 ? ` • ${res.advancedCount} advanced` : ''
      }${res.emailsSent > 0 ? ` • ${res.emailsSent} author email(s) sent` : ''}`,
      'success'
    );
    logAudit(
      `Imported similarity scores (${res.updatedCount} papers)`,
      'BATCH_SIMILARITY',
      `${res.advancedCount} auto-advanced • ${res.emailsSent} emailed`
    );
  };

  const handleDownloadBatchZip = async () => {
    const chosen = submissions.filter((s) => selectedIds.has(s.trackingId));
    if (chosen.length === 0) return;

    setBulkProcessing(true);
    try {
      const zipEntries: Array<{ name: string; data: Uint8Array }> = [];
      let missingCount = 0;

      for (let i = 0; i < chosen.length; i += 3) {
        const chunk = chosen.slice(i, i + 3);
        const results = await Promise.allSettled(
          chunk.map(async (sub) => {
            const res = await guardedFetch(
              `/api/file?trackingId=${encodeURIComponent(sub.trackingId)}&download=1`,
              { credentials: 'include' }
            );
            if (!res.ok) return null;
            const buf = new Uint8Array(await res.arrayBuffer());
            const rawName = sub.fileName || '';
            const extMatch = rawName.match(/\.[a-z0-9]{2,5}$/i);
            const ext = extMatch ? extMatch[0].toLowerCase() : '.pdf';
            return { name: `${sub.trackingId}${ext}`, data: buf };
          })
        );
        for (const r of results) {
          if (r.status === 'fulfilled' && r.value) zipEntries.push(r.value);
          else missingCount += 1;
        }
      }

      if (zipEntries.length === 0) {
        addToast('No attached manuscript files found for the selected rows.', 'error');
        return;
      }

      const blob = buildZipBlob(zipEntries);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ETIMS2027_Manuscripts_Batch_${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      addToast(
        `Downloaded ZIP with ${zipEntries.length} file(s)${
          missingCount > 0 ? ` (${missingCount} without stored file)` : ''
        }`,
        'success'
      );
      logAudit(
        `Downloaded Batch ZIP (${zipEntries.length} manuscripts)`,
        zipEntries.map((e) => e.name).join(', '),
        'For plagiarism screening'
      );
    } finally {
      setBulkProcessing(false);
    }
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

  const handleViewChange = useCallback(
    (view: DashboardView, filter?: string) => {
      const safeView = sanitizeViewForUser(view, allowedViews);
      setActiveView(safeView);
      setSelectedIds(new Set());
      const url = new URL(window.location.href);
      url.searchParams.set('view', safeView);
      if (filter) {
        url.searchParams.set('filter', filter);
      } else {
        url.searchParams.delete('filter');
      }
      window.history.replaceState({}, '', url.toString());
    },
    [allowedViews]
  );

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
    if (savingStages.current.size) {
      addToast('Wait for the current review update to finish.', 'info');
      return;
    }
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
        if (r.status === 'fulfilled') succeededIds.add(ids[idx]);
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
        const sent = results.filter(r => r.status === 'fulfilled' && r.value === 'sent').length;
        const skipped = results.filter(r => r.status === 'fulfilled' && r.value === 'unchanged').length;
        const failed = succeededIds.size - sent - skipped;
        addToast(`Author emails · ${sent} sent · ${skipped} unchanged · ${failed} failed or unconfirmed`, failed ? 'error' : 'info');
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
      const results: PromiseSettledResult<boolean>[] = [];
      for (let start = 0; start < ids.length; start += 4) {
        results.push(...await Promise.allSettled(
          ids.slice(start, start + 4).map(id => patchDelegateRecord(id, { paymentVersion: delegates.find(d => d.delegateId === id)?.paymentVersion, utrVerified: true, utrVerifiedAt: verifiedAt }))
        ));
      }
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

  const handleBulkEmailPass = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;

    setBulkProcessing(true);
    let sent = 0;
    let failed = 0;
    try {
      for (let i = 0; i < ids.length; i += 3) {
        const chunk = ids.slice(i, i + 3);
        const results = await Promise.allSettled(chunk.map((id) => sendDelegatePassEmail(id)));
        for (const res of results) {
          if (res.status === 'fulfilled' && res.value.ok) sent += 1;
          else failed += 1;
        }
      }

      if (sent > 0 && failed === 0) {
        addToast(`Emailed ${sent} delegate pass(es) successfully`, 'success');
        setSelectedIds(new Set());
      } else if (sent > 0) {
        addToast(`Emailed ${sent} pass(es); ${failed} failed (check Email Logs)`, 'error');
      } else {
        addToast(`Failed to email ${failed} selected pass(es)`, 'error');
      }

      logAudit(
        `Bulk Emailed Delegate Passes (${sent}/${ids.length} sent)`,
        ids.join(', '),
        failed > 0 ? `${failed} failed` : 'All delivered'
      );
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleExportSelectedCsv = () => {
    if (activeView === 'submissions') {
      const chosen = submissions.filter((s) => selectedIds.has(s.trackingId));
      exportManuscriptsExcel('ETIMS2027_Selected_Manuscripts.xlsx', chosen);
      addToast(`Exported ${chosen.length} selected manuscripts (.xlsx)`, 'info');
      logAudit(`Exported Selected Manuscripts Excel (${chosen.length} rows)`, 'EXCEL', 'Selected rows');
    } else if (activeView === 'delegates') {
      const chosen = delegates.filter((d) => selectedIds.has(d.delegateId));
      exportDelegatesExcel('ETIMS2027_Selected_Delegates.xlsx', chosen);
      addToast(`Exported ${chosen.length} selected delegates (.xlsx)`, 'info');
      logAudit(`Exported Selected Delegates Excel (${chosen.length} rows)`, 'EXCEL', 'Selected rows');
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
      sessionStorage.removeItem('etims_admin_tab_active');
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
          try {
            sessionStorage.setItem('etims_admin_tab_active', '1');
          } catch {
            // ignore
          }
          setUser(u);
          const allowed = getAllowedViewsForUser(u);
          setActiveView(sanitizeViewForUser('overview', allowed));
          logAudit('Sign in', u.email, `${u.isSuperAdmin ? 'Super Admin' : u.role === 'reviewer' ? 'Reviewer' : 'Faculty'} session started`, u.email);
        }}
      />
    );
  }

  const handleExportFullCsv = () => {
    if (isReviewer) {
      exportManuscriptsExcel('ETIMS2027_Manuscripts_Export.xlsx', submissions);
      logAudit(`Exported Manuscripts Excel (${submissions.length} rows)`, 'EXCEL', 'Full dataset');
    } else {
      exportDelegatesExcel('ETIMS2027_Delegates_Finance_Export.xlsx', delegates);
      logAudit(`Exported Finance Excel (${delegates.length} rows)`, 'EXCEL', 'Full dataset');
    }
  };

  const certificateActions = (<div className="flex flex-wrap items-center justify-between gap-4 bg-[#511124] p-5 text-white">
              <div><h2 className="font-heading text-xl">Participation certificates</h2>
              <p className="mt-1 text-sm text-[#ffedc9]">All verified payments with a submitted paper, across all pages. No check-in required.</p>
              <p className="mt-1 text-xs">Each new certificate is emailed to its delegate. Existing and revoked certificates are skipped.</p></div>
              <button disabled={issuing||syncing} className="rounded-xl bg-[#ffda89] px-5 py-3 text-sm font-bold text-[#481123] disabled:opacity-60"
                onClick={async()=>{
                  setIssuing(true);
                  try{
                    const res=await fetch('/api/delegates',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'issue_certificates'})});
                    const result=await res.json();
                    if(!res.ok||!result.success)throw Error(result.message||'Sync and retry.');
                    if(result.issued)logAudit('Certificates issued','BULK',result.issued+' paid delegates with papers');
                    addToast(result.issued?'Certificates issued: '+result.issued+' · Emails accepted: '+result.sent+' · Failed: '+result.failed:'No new eligible delegates.',result.failed?'error':'success');
                    await loadAllData();
                  }catch{addToast('Could not confirm issuance. Sync before retrying.','error')}
                  finally{setIssuing(false)}
                }}>{issuing?'Issuing…':'Issue all eligible certificates'}</button>
            </div>);
  return (
    <>
      <SessionTimeoutGuard userEmail={user.email} />
      <DashboardLayout
        delegates={allowedViews.includes('delegates') ? delegates : []}
        submissions={allowedViews.includes('submissions') ? submissions : []}
        openRecord={setDetailTarget}
        activeView={activeView}
        onSelectView={(view) => handleViewChange(view)}
        isReviewer={isReviewer}
        isSuperAdmin={isSuperAdmin}
        allowedViews={allowedViews}
        userEmail={user.email}
        delegatesCount={delegates.length}
        pendingUtrCount={pendingUtrCount}
        submissionsCount={submissions.length}
        auditCount={auditEntries.length}
        failedEmailCount={emailCounts.failed + emailCounts.bounced}
        cloudSynced={cloudSynced}
        usageStats={usageStats}
        syncing={syncing}
        lastSyncedAt={lastSyncedAt}
        onRefresh={handleManualRefresh}
        onExportCsv={handleExportFullCsv}
        onLogout={handleLogout}
      >
        {/* UTR Verification Notification Toast */}
        {verifiedBanner && (() => {
          const isDeskBanner = Boolean(verifiedBanner.paymentMode?.toLowerCase().includes('desk'));
          return (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <BellRing className="h-4 w-4" />
                </div>
                <div className="text-xs">
                  <p className="font-bold text-emerald-950">
                    {isDeskBanner ? 'Cash / Desk Payment Verified' : 'UTR Verified'} for{' '}
                    {verifiedBanner.fullName} ({verifiedBanner.delegateId})
                  </p>
                  <p className="text-emerald-800">Saved to cloud database. Send confirmation email below.</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isDeskBanner && (
                  <button
                    type="button"
                    onClick={() =>
                      printDelegateIdCard({
                        delegateId: verifiedBanner.delegateId,
                        fullName: verifiedBanner.fullName,
                        institution: verifiedBanner.institution,
                        category: verifiedBanner.category,
                        badge: verifiedBanner.badge,
                        presentationType: verifiedBanner.presentationType,
                        paymentMode: verifiedBanner.paymentMode,
                        utrVerified: true,
                        photoDataUrl: verifiedBanner.photoDataUrl || (verifiedBanner.hasPhoto ? window.location.origin + '/api/file?delegatePhotoId=' + encodeURIComponent(verifiedBanner.delegateId) : undefined),
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#7B1123]/40 bg-white hover:bg-[#FAF8F5] px-3.5 py-2 text-xs font-bold text-[#7B1123] cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print I-Card</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    const res = await sendDelegatePassEmail(verifiedBanner.delegateId);
                    addToast(res.message, res.ok ? 'success' : 'error');
                    if (res.ok && !isDeskBanner) setVerifiedBanner(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Resend Verified Pass</span>
                </button>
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
          );
        })()}

        {/* Active View Content */}
        {activeView === 'overview' && (() => {
          const regStatus = resolvePortalState(
            cmsConfig?.registrationMode,
            cmsConfig?.registrationOpenAt,
            cmsConfig?.registrationCloseAt
          );
          const subStatus = resolvePortalState(
            cmsConfig?.submissionMode,
            cmsConfig?.submissionOpenAt,
            cmsConfig?.submissionCloseAt
          );
          return (
            <DashboardOverview
              isReviewer={isReviewer}
              allowedViews={allowedViews}
              delegates={delegates}
              submissions={submissions}
              auditEntries={auditEntries}
              pendingUtrCount={pendingUtrCount}
              totalRevenue={totalRevenue}
              duplicateUtrCount={duplicateUtrMap.size}
              trackBreakdown={trackBreakdown}
              cmsUpdatedAt={cmsUpdatedAt}
              currentUserEmail={user?.email || ''}
              canViewAllAudit={isSuperAdmin}
              registrationStatusLabel={regStatus.label}
              registrationState={regStatus.state}
              submissionStatusLabel={subStatus.label}
              submissionState={subStatus.state}
              onNavigate={(view, filter) => handleViewChange(view, filter)}
            />
          );
        })()}

        {activeView === 'certificates' && isSuperAdmin && <div className="space-y-5">
          <div className="overflow-hidden rounded-2xl">{certificateActions}</div>
          <CertificateRegistry delegates={delegates} submissions={submissions}
            manage={del=>setDetailTarget({type:'delegate',id:del.delegateId})}/>
        </div>}
        {activeView === 'delegates' && allowedViews.includes('delegates') && (
          <div className="rounded-3xl border border-[#E7E0D6] bg-white shadow-sm overflow-hidden">
            {isSuperAdmin && certificateActions}
            <FinanceLedger delegates={delegates} refresh={loadAllData}
              open={del => setDetailTarget({type:'delegate',id:del.delegateId})} />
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
          </div>
        )}

        {activeView === 'submissions' && allowedViews.includes('submissions') && (
          <div className="rounded-3xl border border-[#E7E0D6] bg-white shadow-sm overflow-hidden">
            <ManuscriptsTable
              submissions={submissions}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onToggleSelectAll={handleToggleSelectAll}
              onClearSelection={clearSelection}
              onCycleStatus={handleCycleStatus}
              onImportSimilarity={handleBulkImportSimilarity}
              onSelectRow={(sub) => setDetailTarget({ type: 'submission', id: sub.trackingId })}
              onDeleteRow={(sub) =>
                setDeleteConfirm({
                  type: 'submission',
                  ids: [sub.trackingId],
                  label: `${sub.paperTitle} (${sub.trackingId})`,
                })
              }
            />
          </div>
        )}

        {activeView === 'checkin' && allowedViews.includes('checkin') && (
          <div className="rounded-3xl border border-[#E7E0D6] bg-white shadow-sm overflow-hidden">
            <CheckInScanner delegates={delegates} onCheckIn={handleCheckIn} />
          </div>
        )}

        {activeView === 'cms' && allowedViews.includes('cms') && (
          <div className="rounded-3xl border border-[#E7E0D6] bg-white shadow-sm overflow-hidden">
            <SiteCmsEditor
              onToast={addToast}
              onAuditRefresh={() => {
                void fetchAuditLog().then(setAuditEntries);
                void guardedFetch('/api/site-config')
                  .then((r) => (r.ok ? r.json() : null))
                  .then((d) => {
                    setCmsUpdatedAt(d?.config?.updatedAt || null);
                    setCmsConfig(d?.config || null);
                  })
                  .catch(() => {});
              }}
            />
          </div>
        )}

        {activeView === 'broadcast' && allowedViews.includes('broadcast') && (
          <BroadcastPanel
            delegates={delegates}
            submissions={submissions}
            onToast={addToast}
            onBroadcastSent={() => {
              void fetchAuditLog().then(setAuditEntries);
            }}
          />
        )}

        {activeView === 'faculty' && isSuperAdmin && (
          <div className="rounded-3xl border border-[#E7E0D6] bg-white shadow-sm overflow-hidden">
            <FacultyAccessPanel
              superAdminEmail={user.email}
              onToast={addToast}
              onAuditRefresh={() => {
                void fetchAuditLog().then(setAuditEntries);
              }}
            />
          </div>
        )}

        {activeView === 'audit' && allowedViews.includes('audit') && (
          <div className="space-y-4">
            <div className="inline-flex rounded-xl border border-[#E7E0D6] bg-white p-1 shadow-2xs">
              <button
                type="button"
                onClick={() => setAuditSubTab('activity')}
                className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  auditSubTab === 'activity'
                    ? 'bg-[#7B1123] text-white'
                    : 'text-[#57534E] hover:text-[#7B1123]'
                }`}
              >
                System Activity
              </button>
              <button
                type="button"
                onClick={() => setAuditSubTab('email')}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  auditSubTab === 'email'
                    ? 'bg-[#7B1123] text-white'
                    : 'text-[#57534E] hover:text-[#7B1123]'
                }`}
              >
                <span>Email Delivery</span>
                {emailCounts.failed + emailCounts.bounced > 0 && (
                  <span className="rounded-full bg-red-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                    {emailCounts.failed + emailCounts.bounced}
                  </span>
                )}
              </button>
            </div>

            {auditSubTab === 'activity' ? (
              <AuditLogPanel
                entries={auditEntries}
                title={isReviewer ? 'Reviewer Audit Trail' : 'Activity Audit Trail'}
                defaultExpanded
              />
            ) : (
              <EmailDeliveryPanel
                logs={emailLogs}
                counts={emailCounts}
                loading={emailLogsLoading}
                onRefresh={async () => {
                  setEmailLogsLoading(true);
                  const res = await fetchEmailLogs();
                  setEmailLogs(res.logs);
                  setEmailCounts(res.counts);
                  setEmailLogsLoading(false);
                }}
                onToast={addToast}
                onAuditChanged={() => {
                  void fetchAuditLog().then(setAuditEntries);
                  void fetchCloudDelegates().then((r) => setDelegates(r.delegates));
                }}
              />
            )}
          </div>
        )}
      </DashboardLayout>

      {/* Fixed Bottom Bulk Action Bar */}
      {selectedIds.size > 0 && (activeView === 'delegates' || activeView === 'submissions') && (
        <div className="fixed bottom-0 inset-x-0 lg:pl-60 z-40 flex justify-center pointer-events-none sm:px-4">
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
              {activeView === 'submissions' && (
                <>
                  <button
                    type="button"
                    disabled={bulkProcessing}
                    onClick={() => handleBulkSubmissionStatus('Plagiarism Check')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {bulkProcessing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Plagiarism Check'}
                  </button>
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
                  <button
                    type="button"
                    disabled={bulkProcessing}
                    onClick={handleDownloadBatchZip}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {bulkProcessing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Download Batch ZIP'}
                  </button>
                </>
              )}
              {activeView === 'delegates' && (
                <>
                  <button
                    type="button"
                    disabled={bulkProcessing}
                    onClick={handleBulkVerifyUtr}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {bulkProcessing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Verify UTR Selected'}
                  </button>
                  <button
                    type="button"
                    disabled={bulkProcessing}
                    onClick={handleBulkEmailPass}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {bulkProcessing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <>
                        <Mail className="h-3.5 w-3.5" />
                        <span>Email Pass Selected</span>
                      </>
                    )}
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={bulkProcessing}
                onClick={handleExportSelectedCsv}
                className="rounded-xl bg-[#BF982E] hover:bg-[#a98524] px-3 py-1.5 text-xs font-bold text-[#1C1917] cursor-pointer disabled:opacity-50"
              >
                Export Selected Excel
              </button>
              <button
                type="button"
                disabled={bulkProcessing}
                onClick={() =>
                  setDeleteConfirm({
                    type: activeView === 'submissions' ? 'submission' : 'delegate',
                    ids: Array.from(selectedIds),
                    label: `${selectedIds.size} selected ${activeView === 'submissions' ? 'manuscript(s)' : 'delegate(s)'}`,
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
        hasSubmittedPaper={
          detailTarget?.type === 'delegate' && detailRecord
            ? submissions.some(
                (s) =>
                  s.trackingId.trim().toUpperCase() ===
                    (detailRecord as StoredDelegate).delegateId.trim().toUpperCase() &&
                  s.email.trim().toLowerCase() ===
                    (detailRecord as StoredDelegate).email.trim().toLowerCase()
              )
            : false
        }
        onCertificate={isSuperAdmin ? updated=>{
          setDelegates(rows=>rows.map(d=>d.delegateId===updated.delegateId?updated:d));
          logAudit(updated.certificate?.revokedAt?'Certificate revoked':'Certificate issued',updated.delegateId,'Participation certificate');
        }:undefined}
        type={detailTarget?.type || null}
        onClose={() => setDetailTarget(null)}
        onSetStatus={handleSetSubmissionStatus}
        onSaveSimilarity={handleSaveSimilarity}
        onToggleUtr={handleToggleUtr}
        onDelete={(type, id, label) => setDeleteConfirm({ type, ids: [id], label })}
      />
    </>
  );
}
