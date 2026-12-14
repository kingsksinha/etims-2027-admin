import {
  Users,
  ShieldCheck,
  IndianRupee,
  Clock,
  FileText,
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  History,
  Globe,
  CheckCircle2,
} from 'lucide-react';
import RevenueAnalytics from './RevenueAnalytics';
import type { AuditLogEntry, StoredDelegate, StoredSubmission } from '../types';
import type { DashboardView } from './DashboardLayout';

const ACRONYMS = new Set(['UTR', 'OTP', 'CMS', 'QR', 'CSV', 'PDF', 'IP', 'ID', 'API']);

function formatActivityAction(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return 'Activity';
  if (!trimmed.includes('_')) return trimmed;
  return trimmed
    .split('_')
    .filter(Boolean)
    .map((part) => {
      const upper = part.toUpperCase();
      if (ACRONYMS.has(upper)) return upper;
      return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
    })
    .join(' ');
}

function getActivityDotClass(action: string): string {
  const lower = action.toLowerCase();
  if (lower.includes('delete') || lower.includes('reject') || lower.includes('fail')) {
    return 'bg-red-500';
  }
  if (lower.includes('flag') || lower.includes('warn') || lower.includes('pending') || lower.includes('duplicate')) {
    return 'bg-amber-500';
  }
  if (lower.includes('verif') || lower.includes('accept') || lower.includes('sent') || lower.includes('publish')) {
    return 'bg-emerald-500';
  }
  return 'bg-slate-400';
}

interface TrackStat {
  code: string;
  title: string;
  count: number;
}

interface DashboardOverviewProps {
  isReviewer: boolean;
  allowedViews: DashboardView[];
  delegates: StoredDelegate[];
  submissions: StoredSubmission[];
  auditEntries: AuditLogEntry[];
  pendingUtrCount: number;
  totalRevenue: number;
  duplicateUtrCount: number;
  trackBreakdown: TrackStat[];
  cmsUpdatedAt: string | null;
  currentUserEmail?: string;
  canViewAllAudit?: boolean;
  registrationStatusLabel?: string;
  registrationState?: 'open' | 'paused' | 'closed' | 'scheduled';
  submissionStatusLabel?: string;
  submissionState?: 'open' | 'paused' | 'closed' | 'scheduled';
  onNavigate: (view: DashboardView, filter?: string) => void;
}

export default function DashboardOverview({
  isReviewer,
  allowedViews,
  delegates,
  submissions,
  auditEntries,
  pendingUtrCount,
  totalRevenue,
  duplicateUtrCount,
  trackBreakdown,
  cmsUpdatedAt,
  currentUserEmail = '',
  canViewAllAudit = false,
  registrationStatusLabel = 'Open',
  registrationState = 'open',
  submissionStatusLabel = 'Open',
  submissionState = 'open',
  onNavigate,
}: DashboardOverviewProps) {
  const emailVerifiedCount = delegates.filter((d) => d.emailVerified).length;
  const verifiedUtrCount = Math.max(0, delegates.length - pendingUtrCount);
  const verificationRate =
    delegates.length > 0 ? ((verifiedUtrCount / delegates.length) * 100).toFixed(1) : '0.0';
  const avgPerVerified = verifiedUtrCount > 0 ? Math.round(totalRevenue / verifiedUtrCount) : 0;
  const submittedCount = submissions.filter((s) => (s.reviewStatus || 'Submitted') === 'Submitted').length;
  const underReviewCount = submissions.filter((s) => s.reviewStatus === 'Under Review').length;
  const acceptedCount = submissions.filter((s) => s.reviewStatus === 'Accepted').length;
  const canView = (view: DashboardView) => allowedViews.includes(view);
  const showDelegatesAction = canView('delegates');
  const showCheckinAction = canView('checkin');
  const showCmsEdit = canView('cms');
  const showAuditLink = canView('audit');
  const showFinancialOverview = showDelegatesAction || showCheckinAction;
  const showActionCard = isReviewer || showFinancialOverview;
  const showCmsCard = !isReviewer && showCmsEdit;
  const visibleAuditEntries = canViewAllAudit
    ? auditEntries
    : auditEntries.filter(
        (e) =>
          !currentUserEmail ||
          String(e.actor || '').trim().toLowerCase() === currentUserEmail.trim().toLowerCase()
      );
  const bottomCols =
    [showActionCard, true, showCmsCard].filter(Boolean).length === 3
      ? 'lg:grid-cols-3'
      : [showActionCard, true, showCmsCard].filter(Boolean).length === 2
      ? 'lg:grid-cols-2'
      : 'lg:grid-cols-1';

  return (
    <div className="space-y-6">
      {/* Top Row: 4 KPI Cards (Reviewer or Delegate/Finance access only) */}
      {(isReviewer || showFinancialOverview) && (
        <div className="desk-metrics grid grid-cols-2 lg:grid-cols-4">
        {isReviewer ? (
          <>
            <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-mono font-bold uppercase text-[#7B1123]">Manuscripts</span>
                <span className="h-9 w-9 rounded-xl bg-[#7B1123]/10 text-[#7B1123] flex items-center justify-center">
                  <FileText className="h-4 w-4" />
                </span>
              </div>
              <span className="font-sans tabular-nums text-3xl font-bold tracking-tight text-[#1C1917] block">
                {submissions.length}
              </span>
              <span className="text-[11px] font-mono text-[#78716C] mt-1 block">Total assigned</span>
            </div>
            <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-mono font-bold uppercase text-[#7B1123]">Submitted</span>
                <span className="h-9 w-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                  <Clock className="h-4 w-4" />
                </span>
              </div>
              <span className="font-sans tabular-nums text-3xl font-bold tracking-tight text-[#1C1917] block">
                {submittedCount}
              </span>
              <span className="text-[11px] font-mono text-[#78716C] mt-1 block">Awaiting triage</span>
            </div>
            <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-mono font-bold uppercase text-amber-700">Under Review</span>
                <span className="h-9 w-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                  <Clock className="h-4 w-4" />
                </span>
              </div>
              <span className="font-sans tabular-nums text-3xl font-bold tracking-tight text-amber-700 block">
                {underReviewCount}
              </span>
              <span className="text-[11px] font-mono text-[#78716C] mt-1 block">In TPC evaluation</span>
            </div>
            <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-mono font-bold uppercase text-emerald-700">Accepted</span>
                <span className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <CheckCircle2 className="h-4 w-4" />
                </span>
              </div>
              <span className="font-sans tabular-nums text-3xl font-bold tracking-tight text-emerald-700 block">
                {acceptedCount}
              </span>
              <span className="text-[11px] font-mono text-[#78716C] mt-1 block">Approved papers</span>
            </div>
          </>
        ) : (
          <>
            <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-mono font-bold uppercase text-[#57534E]">Delegates</span>
                <span className="h-9 w-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                  <Users className="h-4 w-4" />
                </span>
              </div>
              <span className="font-sans tabular-nums text-3xl font-bold tracking-tight text-[#1C1917] block">
                {delegates.length}
              </span>
              <span className="text-[11px] font-mono text-[#78716C] mt-1 block">
                {emailVerifiedCount} Email OTP verified
              </span>
            </div>
            <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-mono font-bold uppercase text-[#57534E]">Payments verified</span>
                <span className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <ShieldCheck className="h-4 w-4" />
                </span>
              </div>
              <span className="font-sans tabular-nums text-3xl font-bold tracking-tight text-emerald-700 block">
                {verifiedUtrCount}
              </span>
              <span className="text-[11px] font-mono text-[#78716C] mt-1 block">
                {verificationRate}% verification rate
              </span>
            </div>
            <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-mono font-bold uppercase text-[#57534E]">Verified fees</span>
                <span className="h-9 w-9 rounded-xl bg-[#7B1123]/10 text-[#7B1123] flex items-center justify-center">
                  <IndianRupee className="h-4 w-4" />
                </span>
              </div>
              <span className="font-sans tabular-nums text-3xl font-bold tracking-tight text-emerald-700 block">
                ₹ {totalRevenue.toLocaleString('en-IN')}
              </span>
              <span className="text-[11px] font-mono text-[#78716C] mt-1 block">
                Avg. ₹ {avgPerVerified.toLocaleString('en-IN')} / verified
              </span>
            </div>
            <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-mono font-bold uppercase text-[#57534E]">Pending payments</span>
                <span className="h-9 w-9 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
                  <Clock className="h-4 w-4" />
                </span>
              </div>
              <span className="font-sans tabular-nums text-3xl font-bold tracking-tight text-amber-700 block">
                {pendingUtrCount}
              </span>
              <span
                className={`text-[11px] font-mono mt-1 block font-semibold ${
                  pendingUtrCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {pendingUtrCount > 0 ? 'Action required' : 'All caught up'}
              </span>
            </div>
          </>
        )}
        </div>
      )}

      {/* Middle Row: RevenueAnalytics (Delegate/Finance) or Track Distribution (Reviewer) */}
      {isReviewer ? (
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
      ) : showFinancialOverview ? (
        <RevenueAnalytics
          delegates={delegates}
          submissions={submissions}
          auditEntries={auditEntries}
        />
      ) : null}

      {/* Bottom Row: Action Needed, Recent Activity, CMS Status */}
      <div className={`grid gap-5 ${bottomCols}`}>
        {/* Action Needed Card */}
        {showActionCard && (
        <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-sm font-bold text-[#1C1917] flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <span>Action Needed</span>
              </h3>
              <span className="rounded-full bg-[#FAF8F5] border border-[#E7E0D6] px-2 py-0.5 text-[10px] font-mono font-bold text-[#57534E]">
                Live Queue
              </span>
            </div>

            {isReviewer ? (
              <div className="space-y-2 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigate('submissions')}
                  className="w-full flex items-center justify-between rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] hover:border-[#7B1123] px-3.5 py-2.5 text-left transition-colors cursor-pointer"
                >
                  <span className="font-semibold text-[#1C1917]">
                    {submittedCount} Submitted paper{submittedCount === 1 ? '' : 's'} awaiting triage
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#7B1123]" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('submissions')}
                  className="w-full flex items-center justify-between rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] hover:border-[#7B1123] px-3.5 py-2.5 text-left transition-colors cursor-pointer"
                >
                  <span className="font-semibold text-[#1C1917]">
                    {underReviewCount} Under Review
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#7B1123]" />
                </button>
              </div>
            ) : (
              <div className="space-y-2 text-xs">
                {showDelegatesAction && pendingUtrCount===0 && <p className="rounded-xl bg-emerald-50 px-3 py-3 font-semibold text-emerald-800">No payments awaiting verification</p>}
                {showDelegatesAction && pendingUtrCount>0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('delegates', 'pending')}
                    className="w-full flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 hover:border-amber-400 px-3.5 py-2.5 text-left transition-colors cursor-pointer"
                  >
                    <span className="font-semibold text-amber-950">
                      {pendingUtrCount} Pending payment verification{pendingUtrCount === 1 ? '' : 's'}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-amber-700" />
                  </button>
                )}
                {showDelegatesAction && duplicateUtrCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('delegates')}
                    className="w-full flex items-center justify-between rounded-xl border border-red-200 bg-red-50/70 hover:border-red-400 px-3.5 py-2.5 text-left transition-colors cursor-pointer"
                  >
                    <span className="font-semibold text-red-900">
                      {duplicateUtrCount} Duplicate UTR alert{duplicateUtrCount === 1 ? '' : 's'}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-red-700" />
                  </button>
                )}
                {showCheckinAction && (
                  <button
                    type="button"
                    onClick={() => onNavigate('checkin')}
                    className="w-full flex items-center justify-between rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] hover:border-[#7B1123] px-3.5 py-2.5 text-left transition-colors cursor-pointer"
                  >
                    <span className="font-semibold text-[#1C1917]">
                      Open Event-Day QR Check-In Desk
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#7B1123]" />
                  </button>
                )}
                {!showDelegatesAction && !showCheckinAction && (
                  <p className="text-xs text-[#78716C] py-3 text-center">
                    No pending actions assigned to your role.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
        )}

        {/* Recent Activity Card */}
        <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-sm font-bold text-[#1C1917] flex items-center gap-2">
                <History className="h-4 w-4 text-[#7B1123]" />
                <span>Recent Activity</span>
              </h3>
              {showAuditLink && (
                <button
                  type="button"
                  onClick={() => onNavigate('audit')}
                  className="text-[11px] font-mono font-bold text-[#7B1123] hover:underline cursor-pointer"
                >
                  View Full Log →
                </button>
              )}
            </div>

            {visibleAuditEntries.length === 0 ? (
              <p className="text-xs text-[#78716C] py-4 text-center">No recent activity recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#E7E0D6]">
                {visibleAuditEntries.slice(0, 5).map((entry) => (
                  <div key={entry.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${getActivityDotClass(entry.action)}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <span className="font-semibold text-[#1C1917] block truncate">
                          {formatActivityAction(entry.action)}
                        </span>
                        <span className="text-[10px] font-mono text-[#78716C] truncate block">
                          {entry.targetId} &bull; {entry.actor}
                          {entry.ip ? ` • IP: ${entry.ip}` : ''}
                        </span>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-[#78716C] shrink-0">
                      {new Date(entry.timestamp).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* CMS Status Card (CMS Access Only) */}
        {showCmsCard && (
          <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-sm font-bold text-[#1C1917] flex items-center gap-2">
                  <Globe className="h-4 w-4 text-[#7B1123]" />
                  <span>Website CMS Status</span>
                </h3>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold border ${
                    cmsUpdatedAt
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-[#FAF8F5] text-[#57534E] border-[#E7E0D6]'
                  }`}
                >
                  {cmsUpdatedAt ? 'Live Overrides' : 'Brochure Defaults'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-mono font-bold text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span>Portal Live</span>
                </span>
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-bold ${
                    registrationState === 'open'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : registrationState === 'paused'
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : registrationState === 'scheduled'
                          ? 'bg-sky-50 border-sky-200 text-sky-700'
                          : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  Registrations: {registrationStatusLabel}
                </span>
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-bold ${
                    submissionState === 'open'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : submissionState === 'paused'
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : submissionState === 'scheduled'
                          ? 'bg-sky-50 border-sky-200 text-sky-700'
                          : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  CFP: {submissionStatusLabel}
                </span>
              </div>

              <p className="text-xs text-[#57534E] leading-relaxed">
                {cmsUpdatedAt
                  ? `Public portal content was last published on ${new Date(cmsUpdatedAt).toLocaleString('en-IN')}.`
                  : 'Public website is currently displaying the default brochure dates, fees, and banners.'}
              </p>
            </div>

            <div className={`grid gap-2 ${showCmsEdit ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {showCmsEdit && (
                <button
                  type="button"
                  onClick={() => onNavigate('cms')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#7B1123] hover:bg-[#5C1324] px-3 py-2.5 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
                >
                  <span>Edit Portal Content</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#F3D993]" />
                </button>
              )}
              <a
                href="https://etims--2027.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] hover:border-[#7B1123] hover:text-[#7B1123] px-3 py-2.5 text-xs font-bold text-[#1C1917] transition-colors"
              >
                <span>View Live Site</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
