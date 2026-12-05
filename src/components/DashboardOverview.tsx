import {
  Users,
  ShieldCheck,
  IndianRupee,
  Clock,
  FileText,
  AlertTriangle,
  ArrowRight,
  History,
  Globe,
  CheckCircle2,
} from 'lucide-react';
import RevenueAnalytics from './RevenueAnalytics';
import type { AuditLogEntry, StoredDelegate, StoredSubmission } from '../types';
import type { DashboardView } from './DashboardLayout';

interface TrackStat {
  code: string;
  title: string;
  count: number;
}

interface DashboardOverviewProps {
  isReviewer: boolean;
  delegates: StoredDelegate[];
  submissions: StoredSubmission[];
  auditEntries: AuditLogEntry[];
  pendingUtrCount: number;
  totalRevenue: number;
  duplicateUtrCount: number;
  trackBreakdown: TrackStat[];
  cmsUpdatedAt: string | null;
  onNavigate: (view: DashboardView, filter?: string) => void;
}

export default function DashboardOverview({
  isReviewer,
  delegates,
  submissions,
  auditEntries,
  pendingUtrCount,
  totalRevenue,
  duplicateUtrCount,
  trackBreakdown,
  cmsUpdatedAt,
  onNavigate,
}: DashboardOverviewProps) {
  const emailVerifiedCount = delegates.filter((d) => d.emailVerified).length;
  const submittedCount = submissions.filter((s) => (s.reviewStatus || 'Submitted') === 'Submitted').length;
  const underReviewCount = submissions.filter((s) => s.reviewStatus === 'Under Review').length;
  const acceptedCount = submissions.filter((s) => s.reviewStatus === 'Accepted').length;

  return (
    <div className="space-y-6">
      {/* Top Row: 4 KPI Cards */}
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
                {submittedCount}
              </span>
            </div>
            <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-amber-700 mb-2">
                <span className="text-[11px] font-mono font-bold uppercase">Under Review</span>
                <Clock className="h-4 w-4" />
              </div>
              <span className="font-heading text-3xl font-black text-amber-700 block">
                {underReviewCount}
              </span>
            </div>
            <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-emerald-700 mb-2">
                <span className="text-[11px] font-mono font-bold uppercase">Accepted</span>
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <span className="font-heading text-3xl font-black text-emerald-700 block">
                {acceptedCount}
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
              <span className="text-[11px] font-mono text-[#78716C] mt-1 block">
                {emailVerifiedCount} Email OTP verified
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

      {/* Middle Row: RevenueAnalytics (Admin) or Track Distribution (Reviewer) */}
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
      ) : (
        <RevenueAnalytics
          delegates={delegates}
          submissions={submissions}
          auditEntries={auditEntries}
        />
      )}

      {/* Bottom Row: Action Needed, Recent Activity, CMS Status */}
      <div className={`grid gap-5 ${isReviewer ? 'lg:grid-cols-2' : 'lg:grid-cols-3'}`}>
        {/* Action Needed Card */}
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
                <button
                  type="button"
                  onClick={() => onNavigate('delegates', 'pending')}
                  className="w-full flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 hover:border-amber-400 px-3.5 py-2.5 text-left transition-colors cursor-pointer"
                >
                  <span className="font-semibold text-amber-950">
                    {pendingUtrCount} Pending UTR verification{pendingUtrCount === 1 ? '' : 's'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-amber-700" />
                </button>
                {duplicateUtrCount > 0 && (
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
              </div>
            )}
          </div>
        </div>

        {/* Recent Activity Card */}
        <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-sm font-bold text-[#1C1917] flex items-center gap-2">
                <History className="h-4 w-4 text-[#7B1123]" />
                <span>Recent Activity</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('audit')}
                className="text-[11px] font-mono font-bold text-[#7B1123] hover:underline cursor-pointer"
              >
                View Full Log →
              </button>
            </div>

            {auditEntries.length === 0 ? (
              <p className="text-xs text-[#78716C] py-4 text-center">No recent activity recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#E7E0D6]">
                {auditEntries.slice(0, 5).map((entry) => (
                  <div key={entry.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-[#1C1917] block truncate">{entry.action}</span>
                      <span className="text-[10px] font-mono text-[#78716C] truncate block">
                        {entry.targetId} &bull; {entry.actor}
                        {entry.ip ? ` • IP: ${entry.ip}` : ''}
                      </span>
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

        {/* CMS Status Card (Admin Only) */}
        {!isReviewer && (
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

              <p className="text-xs text-[#57534E] leading-relaxed">
                {cmsUpdatedAt
                  ? `Public portal content was last published on ${new Date(cmsUpdatedAt).toLocaleString('en-IN')}.`
                  : 'Public website is currently displaying the default brochure dates, fees, and banners.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('cms')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#7B1123] hover:bg-[#5C1324] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
            >
              <span>Edit Website Content</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#F3D993]" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
