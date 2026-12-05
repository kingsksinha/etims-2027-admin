import { useState, useEffect, useCallback } from 'react';
import {
  Globe,
  Save,
  RotateCcw,
  Megaphone,
  Calendar,
  CreditCard,
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { guardedFetch } from '../utils/apiGuard';

export interface CmsTimelineItem {
  milestone: string;
  statusText: string;
  dateRaw: string;
  note: string;
}

export interface CmsFeeCategory {
  category: string;
  badge: string;
  earlyFee: number;
  regularFee: number;
  scope: string;
}

export interface SiteConfigData {
  announcementEnabled: boolean;
  announcementText: string;
  submissionsDemoMode: boolean;
  registrationDemoMode: boolean;
  tagline: string;
  dateDisplay: string;
  modeVenueText: string;
  callForPapersHeadline: string;
  contactEmail: string;
  contactPhone: string;
  earlyDeadline: string;
  finalDeadline: string;
  inclusions: string;
  timeline: CmsTimelineItem[];
  categories: CmsFeeCategory[];
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_SITE_CONFIG: SiteConfigData = {
  announcementEnabled: false,
  announcementText:
    'Call for Papers opens in January 2027. Portal submissions and delegate registrations are currently in Preview / Demo mode.',
  submissionsDemoMode: true,
  registrationDemoMode: true,
  tagline: '1st National Conference on Emerging Technologies, Innovation and Multidisciplinary Studies',
  dateDisplay: '23–24 July 2027',
  modeVenueText: 'Physical Mode · NSIT Campus, Bihta',
  callForPapersHeadline:
    'Call for Papers - open to researchers, faculty, industry professionals and students across disciplines',
  contactEmail: 'etims2027@nsiterp.in',
  contactPhone: '+91 83402 58426',
  earlyDeadline: '20 June 2027',
  finalDeadline: '10 July 2027',
  inclusions:
    'Fees include conference participation, materials, refreshments/meals and applicable certificate. Publication charges, if any, will be notified separately.',
  timeline: [
    {
      milestone: 'Call for Papers Release',
      statusText: 'Jan 2027',
      dateRaw: '2027-01-01',
      note: 'Official circular and CFP portal opening across all 8 tracks',
    },
    {
      milestone: 'Full Paper Submission Deadline',
      statusText: '30 Mar 2027',
      dateRaw: '2027-03-30',
      note: 'Submission of original, unpublished full-length papers (abstract ~250–300 words)',
    },
    {
      milestone: 'Acceptance Notification',
      statusText: '31 May 2027',
      dateRaw: '2027-05-31',
      note: 'Peer review evaluation results communicated to corresponding authors',
    },
    {
      milestone: 'Camera-Ready Submission Deadline',
      statusText: '20 Jun 2027',
      dateRaw: '2027-06-20',
      note: 'Final formatted paper submission incorporating reviewer feedback',
    },
    {
      milestone: 'Early Registration Deadline',
      statusText: '20 Jun 2027',
      dateRaw: '2027-06-20',
      note: 'Early-bird discounted registration fee deadline for authors & delegates',
    },
    {
      milestone: 'Final Registration Deadline',
      statusText: '10 Jul 2027',
      dateRaw: '2027-07-10',
      note: 'Last date for delegate registration and inclusion in final session program',
    },
    {
      milestone: 'Conference Inauguration & Technical Sessions',
      statusText: '23–24 Jul 2027',
      dateRaw: '2027-07-23',
      note: 'Physical mode at NSIT Campus, Bihta (dates tentative; provisional; subject to approvals)',
    },
  ],
  categories: [
    {
      category: 'Faculty / Academicians',
      badge: 'Faculty Delegate',
      earlyFee: 2500,
      regularFee: 3000,
      scope: 'Faculty members, university professors, and academic educators presenting or attending.',
    },
    {
      category: 'Industry Professionals',
      badge: 'Corporate / Industry',
      earlyFee: 3500,
      regularFee: 4000,
      scope: 'Corporate researchers, industrial practitioners, consultants, and entrepreneurs.',
    },
    {
      category: 'Research Scholars / PG',
      badge: 'PG & PhD Scholars',
      earlyFee: 1500,
      regularFee: 2000,
      scope: 'Doctoral candidates, research fellows, and postgraduate scholars.',
    },
    {
      category: 'UG Students',
      badge: 'Undergraduate',
      earlyFee: 800,
      regularFee: 1000,
      scope: 'Enrolled undergraduate students presenting original projects or multidisciplinary papers.',
    },
    {
      category: 'Non-presenting Co-author / Attendee',
      badge: 'Attendee / Co-author',
      earlyFee: 500,
      regularFee: 500,
      scope: 'Non-presenting co-authors, academic attendees, delegates, and observers.',
    },
  ],
};

interface SiteCmsEditorProps {
  onToast: (message: string, type: 'success' | 'error' | 'info') => void;
  onAuditRefresh?: () => void;
}

export default function SiteCmsEditor({ onToast, onAuditRefresh }: SiteCmsEditorProps) {
  const [config, setConfig] = useState<SiteConfigData>(DEFAULT_SITE_CONFIG);
  const [activeSection, setActiveSection] = useState<'banner' | 'hero' | 'dates' | 'fees'>('banner');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchConfig = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await guardedFetch('/api/site-config');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || 'Unable to load website configuration');
      }
      if (data?.config && typeof data.config === 'object') {
        setConfig({
          ...DEFAULT_SITE_CONFIG,
          ...data.config,
          timeline: Array.isArray(data.config.timeline) ? data.config.timeline : DEFAULT_SITE_CONFIG.timeline,
          categories: Array.isArray(data.config.categories)
            ? data.config.categories
            : DEFAULT_SITE_CONFIG.categories,
        });
      } else {
        setConfig(DEFAULT_SITE_CONFIG);
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Failed to load CMS config');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchConfig();
  }, [fetchConfig]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await guardedFetch('/api/site-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || 'Failed to publish site changes');
      }
      if (data?.config) {
        setConfig((prev) => ({ ...prev, ...data.config }));
      }
      onToast('Website content published live!', 'success');
      onAuditRefresh?.();
    } catch (err: any) {
      onToast(err?.message || 'Unable to publish changes', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm('Reset all public website copy, dates, and fees back to default brochure values?')) {
      return;
    }
    setResetting(true);
    try {
      const res = await guardedFetch('/api/site-config', { method: 'DELETE' });
      if (!res.ok) {
        throw new Error('Failed to reset site configuration');
      }
      setConfig(DEFAULT_SITE_CONFIG);
      onToast('Website content reset to brochure defaults.', 'info');
      onAuditRefresh?.();
    } catch (err: any) {
      onToast(err?.message || 'Reset failed', 'error');
    } finally {
      setResetting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-12 flex items-center justify-center gap-2.5 text-sm font-mono text-[#7B1123]">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Loading live website configuration...</span>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E7E0D6] pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-[#7B1123]">
            <Globe className="h-3.5 w-3.5" />
            Live Website Content Management (CMS)
          </span>
          <h3 className="font-heading text-lg font-bold text-[#1C1917] mt-0.5">
            Edit Public Website Content &amp; Schedules
          </h3>
          {config.updatedAt ? (
            <p className="text-[11px] font-mono text-[#57534E] mt-1 flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              <span>
                Last published {new Date(config.updatedAt).toLocaleString('en-IN')} by {config.updatedBy || 'Admin'}
              </span>
            </p>
          ) : (
            <p className="text-[11px] font-mono text-[#78716C] mt-1">
              Using default brochure values — publish changes to override live site content.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="https://etims--2027.vercel.app"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#BF982E]/50 bg-[#FAF8F5] hover:border-[#7B1123] px-3.5 py-2.5 text-xs font-bold text-[#7B1123] transition-colors"
          >
            <span>Preview Live Site</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            disabled={resetting || saving}
            onClick={() => void handleReset()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white hover:border-[#7B1123] px-3.5 py-2.5 text-xs font-bold text-[#57534E] cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{resetting ? 'Resetting...' : 'Reset Defaults'}</span>
          </button>
          <button
            type="button"
            disabled={saving || resetting}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#7B1123] hover:bg-[#5C1324] px-4 py-2.5 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5 text-[#F3D993]" />}
            <span>{saving ? 'Publishing...' : 'Publish Live Changes'}</span>
          </button>
        </div>
      </div>

      {/* Horizontal Section Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'banner' as const, label: 'Banner & Demo Mode', icon: Megaphone },
          { id: 'hero' as const, label: 'Hero & Contact', icon: Sparkles },
          { id: 'dates' as const, label: 'Important Dates', icon: Calendar },
          { id: 'fees' as const, label: 'Fees & Deadlines', icon: CreditCard },
        ].map((sec) => {
          const Icon = sec.icon;
          const active = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveSection(sec.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer border ${
                active
                  ? 'bg-[#7B1123] text-white border-[#7B1123] shadow-xs'
                  : 'bg-[#FAF8F5] text-[#57534E] border-[#E7E0D6] hover:border-[#7B1123]/50'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#F3D993]' : 'text-[#7B1123]'}`} />
              <span>{sec.label}</span>
            </button>
          );
        })}
      </div>

      {loadError && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* 1. Announcement Banner & Demo Toggles */}
      {activeSection === 'banner' && (
        <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF8F5] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="inline-flex items-center gap-2 font-heading text-sm font-bold text-[#1C1917]">
              <Megaphone className="h-4 w-4 text-[#7B1123]" />
              <span>Site-Wide Announcement Banner</span>
            </h4>
            <label className="inline-flex items-center gap-2 text-xs font-mono font-bold text-[#1C1917] cursor-pointer">
              <input
                type="checkbox"
                checked={config.announcementEnabled}
                onChange={(e) => setConfig((c) => ({ ...c, announcementEnabled: e.target.checked }))}
                className="h-4 w-4 accent-[#7B1123] rounded cursor-pointer"
              />
              <span>Visible</span>
            </label>
          </div>
          <textarea
            rows={2}
            value={config.announcementText}
            onChange={(e) => setConfig((c) => ({ ...c, announcementText: e.target.value }))}
            placeholder="Top banner announcement shown across all public pages..."
            className="w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 py-2.5 text-xs text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
          />
          <div className="flex flex-wrap gap-4 pt-1 border-t border-[#E7E0D6]">
            <label className="inline-flex items-center gap-2 text-xs text-[#44403C] cursor-pointer">
              <input
                type="checkbox"
                checked={config.submissionsDemoMode}
                onChange={(e) => setConfig((c) => ({ ...c, submissionsDemoMode: e.target.checked }))}
                className="h-4 w-4 accent-[#7B1123] rounded cursor-pointer"
              />
              <span>Paper Submission Demo Notice</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-[#44403C] cursor-pointer">
              <input
                type="checkbox"
                checked={config.registrationDemoMode}
                onChange={(e) => setConfig((c) => ({ ...c, registrationDemoMode: e.target.checked }))}
                className="h-4 w-4 accent-[#7B1123] rounded cursor-pointer"
              />
              <span>Delegate Registration Demo Notice</span>
            </label>
          </div>
        </div>
      )}

      {/* 2. Hero & Contact Info */}
      {activeSection === 'hero' && (
        <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF8F5] p-5 space-y-3">
          <h4 className="inline-flex items-center gap-2 font-heading text-sm font-bold text-[#1C1917]">
            <Sparkles className="h-4 w-4 text-[#BF982E]" />
            <span>Hero &amp; Secretariat Contact Info</span>
          </h4>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
                Conference Dates
              </label>
              <input
                type="text"
                value={config.dateDisplay}
                onChange={(e) => setConfig((c) => ({ ...c, dateDisplay: e.target.value }))}
                className="w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
                Mode &amp; Venue Label
              </label>
              <input
                type="text"
                value={config.modeVenueText}
                onChange={(e) => setConfig((c) => ({ ...c, modeVenueText: e.target.value }))}
                className="w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
                Contact Email
              </label>
              <input
                type="email"
                value={config.contactEmail}
                onChange={(e) => setConfig((c) => ({ ...c, contactEmail: e.target.value }))}
                className="w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
                Convenor Phone
              </label>
              <input
                type="text"
                value={config.contactPhone}
                onChange={(e) => setConfig((c) => ({ ...c, contactPhone: e.target.value }))}
                className="w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
              Call for Papers Headline
            </label>
            <input
              type="text"
              value={config.callForPapersHeadline}
              onChange={(e) => setConfig((c) => ({ ...c, callForPapersHeadline: e.target.value }))}
              className="w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* 3. Important Dates Timeline */}
      {activeSection === 'dates' && (
        <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF8F5] p-5 space-y-3">
        <h4 className="inline-flex items-center gap-2 font-heading text-sm font-bold text-[#1C1917]">
          <Calendar className="h-4 w-4 text-[#7B1123]" />
          <span>Important Dates &amp; Milestones</span>
        </h4>
        <div className="space-y-2.5">
          {config.timeline.map((item, idx) => (
            <div
              key={idx}
              className="grid gap-2.5 sm:grid-cols-12 rounded-xl border border-[#E7E0D6] bg-white p-3 items-center"
            >
              <div className="sm:col-span-4">
                <input
                  type="text"
                  value={item.milestone}
                  onChange={(e) => {
                    const next = [...config.timeline];
                    next[idx] = { ...next[idx], milestone: e.target.value };
                    setConfig((c) => ({ ...c, timeline: next }));
                  }}
                  placeholder="Milestone name"
                  className="w-full rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-semibold text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <input
                  type="text"
                  value={item.statusText}
                  onChange={(e) => {
                    const next = [...config.timeline];
                    next[idx] = { ...next[idx], statusText: e.target.value };
                    setConfig((c) => ({ ...c, timeline: next }));
                  }}
                  placeholder="e.g. 30 Mar 2027"
                  className="w-full rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-2.5 py-1.5 font-mono text-xs font-bold text-[#7B1123] focus:border-[#7B1123] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-6">
                <input
                  type="text"
                  value={item.note}
                  onChange={(e) => {
                    const next = [...config.timeline];
                    next[idx] = { ...next[idx], note: e.target.value };
                    setConfig((c) => ({ ...c, timeline: next }));
                  }}
                  placeholder="Description / note"
                  className="w-full rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-2.5 py-1.5 text-xs text-[#57534E] focus:border-[#7B1123] focus:outline-none"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      )}

      {/* 4. Registration Fees & Deadlines */}
      {activeSection === 'fees' && (
        <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF8F5] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="inline-flex items-center gap-2 font-heading text-sm font-bold text-[#1C1917]">
            <CreditCard className="h-4 w-4 text-[#7B1123]" />
            <span>Registration Fees &amp; Deadlines</span>
          </h4>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="text-[11px] font-mono text-[#57534E]">
              Early:
              <input
                type="text"
                value={config.earlyDeadline}
                onChange={(e) => setConfig((c) => ({ ...c, earlyDeadline: e.target.value }))}
                className="ml-1.5 w-32 rounded-lg border border-[#E7E0D6] bg-white px-2 py-1 font-mono text-xs font-bold text-[#7B1123]"
              />
            </label>
            <label className="text-[11px] font-mono text-[#57534E]">
              Final:
              <input
                type="text"
                value={config.finalDeadline}
                onChange={(e) => setConfig((c) => ({ ...c, finalDeadline: e.target.value }))}
                className="ml-1.5 w-32 rounded-lg border border-[#E7E0D6] bg-white px-2 py-1 font-mono text-xs font-bold text-[#8C6D1F]"
              />
            </label>
          </div>
        </div>

        <div className="space-y-2.5">
          {config.categories.map((cat, idx) => (
            <div
              key={idx}
              className="grid gap-2.5 sm:grid-cols-12 rounded-xl border border-[#E7E0D6] bg-white p-3 items-center"
            >
              <div className="sm:col-span-4">
                <span className="block text-xs font-bold text-[#1C1917]">{cat.category}</span>
                <span className="text-[10px] font-mono text-[#78716C]">{cat.badge}</span>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[9px] font-mono uppercase text-[#78716C]">Early (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={cat.earlyFee}
                  onChange={(e) => {
                    const next = [...config.categories];
                    next[idx] = { ...next[idx], earlyFee: Math.max(0, Number(e.target.value) || 0) };
                    setConfig((c) => ({ ...c, categories: next }));
                  }}
                  className="w-full rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-2.5 py-1.5 font-mono text-xs font-bold text-[#7B1123] focus:border-[#7B1123] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[9px] font-mono uppercase text-[#78716C]">Regular (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={cat.regularFee}
                  onChange={(e) => {
                    const next = [...config.categories];
                    next[idx] = { ...next[idx], regularFee: Math.max(0, Number(e.target.value) || 0) };
                    setConfig((c) => ({ ...c, categories: next }));
                  }}
                  className="w-full rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-2.5 py-1.5 font-mono text-xs font-bold text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[9px] font-mono uppercase text-[#78716C]">Scope</label>
                <input
                  type="text"
                  value={cat.scope}
                  onChange={(e) => {
                    const next = [...config.categories];
                    next[idx] = { ...next[idx], scope: e.target.value };
                    setConfig((c) => ({ ...c, categories: next }));
                  }}
                  className="w-full rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-2.5 py-1.5 text-xs text-[#57534E] focus:border-[#7B1123] focus:outline-none"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      )}
    </div>
  );
}
