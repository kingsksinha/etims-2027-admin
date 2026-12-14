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
  Layers,
  Users,
  MapPin,
  FileText,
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

export interface CmsTrackItem {
  id: string;
  code: string;
  title: string;
  tagline: string;
  topicsText: string;
}

export type PortalMode = 'open' | 'paused' | 'closed' | 'auto';

export function resolvePortalState(
  mode: PortalMode | undefined,
  openAt?: string,
  closeAt?: string
): { state: 'open' | 'paused' | 'closed' | 'scheduled'; label: string } {
  if (mode === 'paused') return { state: 'paused', label: 'Paused' };
  if (mode === 'closed') return { state: 'closed', label: 'Closed' };
  if (mode === 'auto') {
    const todayIst = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    if (openAt && todayIst < openAt) {
      return { state: 'scheduled', label: `Opens ${openAt}` };
    }
    if (closeAt && todayIst > closeAt) {
      return { state: 'closed', label: `Closed (${closeAt})` };
    }
    return { state: 'open', label: closeAt ? `Open until ${closeAt}` : 'Open (Auto)' };
  }
  return { state: 'open', label: 'Open' };
}

export interface SiteConfigData {
  galleryList?: string;
  speakerList?: string;
  sessionList?: string;
  publicationPolicy?: string;
  refundPolicy?: string;
  announcementEnabled: boolean;
  announcementText: string;
  submissionsDemoMode: boolean;
  registrationDemoMode: boolean;
  registrationMode?: PortalMode;
  registrationOpenAt?: string;
  registrationCloseAt?: string;
  submissionMode?: PortalMode;
  submissionOpenAt?: string;
  submissionCloseAt?: string;
  feeTierMode?: 'auto' | 'early' | 'regular';
  tagline: string;
  dateDisplay: string;
  modeVenueText: string;
  callForPapersHeadline: string;
  contactEmail: string;
  contactPhone: string;
  earlyDeadline: string;
  finalDeadline: string;
  inclusions: string;
  upiId: string;
  bankAccountName: string;
  bankBranch: string;
  bankIfsc: string;
  timeline: CmsTimelineItem[];
  categories: CmsFeeCategory[];
  tracks: CmsTrackItem[];
  convenorName: string;
  convenorTitle: string;
  chiefPatronName: string;
  chiefPatronDesignation: string;
  patronName: string;
  patronDesignation: string;
  coPatronName: string;
  coPatronDesignation: string;
  hostName: string;
  hostLocation: string;
  hostFullAddress: string;
  hostDescription: string;
  submissionNote: string;
  plagiarismLimit: string;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_SITE_CONFIG: SiteConfigData = {
  announcementEnabled: false,
  announcementText:
    'Call for Papers and Delegate Registrations are open for ETIMS 2027 (23–24 July 2027 at NSIT Bihta, Patna).',
  submissionsDemoMode: false,
  registrationDemoMode: false,
  registrationMode: 'open',
  registrationOpenAt: '2026-12-01',
  registrationCloseAt: '2027-07-10',
  submissionMode: 'open',
  submissionOpenAt: '2026-12-01',
  submissionCloseAt: '2027-03-30',
  feeTierMode: 'auto',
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
  upiId: 'etims2027@nsitbihta.sbi',
  bankAccountName: 'NSIT ETIMS 2027 Conference',
  bankBranch: 'SBI, Bihta Campus, Patna',
  bankIfsc: 'SBIN0006378',
  tracks: [
    {
      id: 'track-1',
      code: 'T1',
      title: 'Computer Science and Artificial Intelligence',
      tagline: 'AI, machine learning, data science, HPC, cybersecurity, computer vision & software engineering',
      topicsText: 'AI & ML, Data science, Cloud & HPC, Cybersecurity & blockchain, Computer vision & NLP, Software engineering',
    },
    {
      id: 'track-2',
      code: 'T2',
      title: 'Civil Engineering and Infrastructure',
      tagline: 'Structural, geotechnical, transportation, environmental engineering, materials & geospatial tech',
      topicsText: 'Structural & geotechnical, Pavements, Water resources & environment, Construction management, Geospatial tech',
    },
    {
      id: 'track-3',
      code: 'T3',
      title: 'Electrical, Electronics & Communication Engineering',
      tagline: 'Power systems, renewable integration, smart grids, VLSI, embedded systems, IoT & 5G/6G',
      topicsText: 'Smart grids & power systems, VLSI & embedded systems, IoT & sensor networks, Signal processing, 5G/6G',
    },
    {
      id: 'track-4',
      code: 'T4',
      title: 'Mechanical Engineering & Manufacturing',
      tagline: 'Thermal & fluid systems, robotics, automation, additive manufacturing & sustainable mobility',
      topicsText: 'Thermal & fluid engineering, Robotics & mechatronics, Additive manufacturing, Composite materials, EV & mobility',
    },
    {
      id: 'track-5',
      code: 'T5',
      title: 'Applied Sciences & Mathematical Modelling',
      tagline: 'Computational physics, chemical sciences, applied mathematics, optimization & nanotechnology',
      topicsText: 'Applied mathematics & optimization, Functional materials & nanotech, Computational physics, Green chemistry',
    },
    {
      id: 'track-6',
      code: 'T6',
      title: 'Management, Entrepreneurship & Innovation',
      tagline: 'Digital transformation, supply chain resilience, FinTech, startup ecosystems & sustainable business',
      topicsText: 'Digital transformation, Supply chain & operations, FinTech & analytics, Startup innovation, ESG & governance',
    },
    {
      id: 'track-7',
      code: 'T7',
      title: 'Humanities, Social Sciences & Education',
      tagline: 'NEP 2020 pedagogy, technology ethics, digital literacy, linguistics & socio-economic policy',
      topicsText: 'NEP 2020 & EdTech, AI ethics & policy, Digital humanities, Rural & regional development',
    },
    {
      id: 'track-8',
      code: 'T8',
      title: 'Clean Energy, Climate & Multidisciplinary Studies',
      tagline: 'Solar/hydrogen systems, climate resilience, smart agriculture, healthcare tech & rural engineering',
      topicsText: 'Solar & green hydrogen, Climate resilience, Agri-tech & IoT, Biomedical & healthcare tech',
    },
  ],
  convenorName: 'Dr. Atif Hussain',
  convenorTitle: 'Assistant Professor, Department of Civil Engineering',
  chiefPatronName: 'Mr. M. M. Singh',
  chiefPatronDesignation: 'Chairman, NSIT',
  patronName: 'Mrs. Nitu Singh',
  patronDesignation: 'Managing Director, NSIT',
  coPatronName: 'Dr. Jyotirmayee Dalei',
  coPatronDesignation: 'Director, NSIT',
  hostName: 'Netaji Subhas Institute of Technology (NSIT)',
  hostLocation: 'Amhara, Bihta, Patna, Bihar, India (~30 km from Patna)',
  hostFullAddress: 'Amhara, Bihta, Patna, Bihar – 801106, India',
  hostDescription:
    'Established in 2007, Netaji Subhas Institute of Technology (NSIT) is located at Amhara, Bihta, approximately 30 km from Patna, Bihar. Spread over approximately 9.2 acres, the campus provides laboratories, workshops, a digital library, auditorium, hostels and sports facilities for rigorous academic exchange.',
  submissionNote:
    'Manuscripts must be original, unpublished work formatted in IEEE two-column style (max 6 pages, PDF/DOCX up to 3 MB, abstract 150–250 words).',
  plagiarismLimit: '15% similarity index (Turnitin / iThenticate)',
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
      note: 'Submission of original, unpublished full-length papers (abstract 150–250 words)',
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
  const [activeSection, setActiveSection] = useState<
    'banner' | 'hero' | 'dates' | 'fees' | 'tracks' | 'committees' | 'venue' | 'submission'
  >('banner');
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
          tracks: Array.isArray(data.config.tracks) ? data.config.tracks : DEFAULT_SITE_CONFIG.tracks,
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
          { id: 'banner' as const, label: 'Banner & Controls', icon: Megaphone },
          { id: 'hero' as const, label: 'Hero & Contact', icon: Sparkles },
          { id: 'dates' as const, label: 'Important Dates', icon: Calendar },
          { id: 'fees' as const, label: 'Fees & UPI', icon: CreditCard },
          { id: 'tracks' as const, label: 'Tracks (T1–T8)', icon: Layers },
          { id: 'committees' as const, label: 'Committees', icon: Users },
          { id: 'venue' as const, label: 'Venue & Host', icon: MapPin },
          { id: 'submission' as const, label: 'Submissions', icon: FileText },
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

      {/* 1. Announcement Banner & Portal Lifecycle Controls */}
      {activeSection === 'banner' && (
        <div className="space-y-4">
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
          </div>

          <details className="rounded-xl border border-stone-200 p-4">
            <summary className="cursor-pointer font-bold">Speakers, programme and policies</summary>
            <p className="my-3 text-xs">Publish confirmed details only. Use one line per speaker or session, with fields separated by |. Leave blank to show pending information.</p>
            {([
              ['galleryList','Campus and event photos · Caption | HTTPS image URL'],
              ['speakerList','Keynotes · Name | Role and institution | HTTPS photo URL (optional)'],
              ['sessionList','Programme · Date and time (IST) | Session | Room (optional)'],
              ['publicationPolicy','Publication, indexing and any separate charges'],
              ['refundPolicy','Refunds, cancellation and paper rejection policy']
            ] as const).map(([field,label])=><label key={field} className="mt-3 block text-sm">{label}
              <textarea rows={3} maxLength={5000} value={config[field]||''}
                onChange={e=>setConfig(c=>({...c,[field]:e.target.value}))}
                className="mt-1 w-full rounded-xl border border-stone-300 p-3"/>
            </label>)}
          </details>
          <div className="grid gap-4 md:grid-cols-2">
            {(
              [
                {
                  title: 'Delegate Registrations',
                  modeKey: 'registrationMode' as const,
                  openKey: 'registrationOpenAt' as const,
                  closeKey: 'registrationCloseAt' as const,
                },
                {
                  title: 'Manuscript Submissions (CFP)',
                  modeKey: 'submissionMode' as const,
                  openKey: 'submissionOpenAt' as const,
                  closeKey: 'submissionCloseAt' as const,
                },
              ] as const
            ).map((panel) => {
              const mode: PortalMode = config[panel.modeKey] || 'open';
              const openAt = config[panel.openKey] || '';
              const closeAt = config[panel.closeKey] || '';
              const resolved = resolvePortalState(mode, openAt, closeAt);
              const badgeCls =
                resolved.state === 'open'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : resolved.state === 'paused'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : resolved.state === 'scheduled'
                  ? 'bg-sky-50 text-sky-700 border-sky-200'
                  : 'bg-red-50 text-red-700 border-red-200';

              return (
                <div
                  key={panel.modeKey}
                  className="rounded-2xl border border-[#E7E0D6] bg-[#FAF8F5] p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-heading text-sm font-bold text-[#1C1917]">{panel.title}</h4>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold border ${badgeCls}`}>
                      {resolved.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'open' as const, label: 'Start / Open', activeCls: 'bg-emerald-600 text-white border-emerald-600' },
                        { id: 'paused' as const, label: 'Pause', activeCls: 'bg-amber-600 text-white border-amber-600' },
                        { id: 'closed' as const, label: 'End / Close', activeCls: 'bg-red-600 text-white border-red-600' },
                        { id: 'auto' as const, label: 'Auto by Date', activeCls: 'bg-[#7B1123] text-white border-[#7B1123]' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setConfig((c) => ({
                            ...c,
                            [panel.modeKey]: opt.id,
                            submissionsDemoMode: false,
                            registrationDemoMode: false,
                          }))
                        }
                        className={`rounded-xl px-2 py-2 text-[11px] font-bold border transition-all cursor-pointer ${
                          mode === opt.id
                            ? opt.activeCls
                            : 'bg-white text-[#57534E] border-[#E7E0D6] hover:border-[#7B1123]/40'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
                        Auto-Open Date
                      </label>
                      <input
                        type="date"
                        value={openAt}
                        onChange={(e) =>
                          setConfig((c) => ({ ...c, [panel.openKey]: e.target.value, [panel.modeKey]: 'auto' }))
                        }
                        className="w-full rounded-xl border border-[#E7E0D6] bg-white px-2.5 py-1.5 font-mono text-xs text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
                        Auto-Close Date
                      </label>
                      <input
                        type="date"
                        value={closeAt}
                        onChange={(e) =>
                          setConfig((c) => ({ ...c, [panel.closeKey]: e.target.value, [panel.modeKey]: 'auto' }))
                        }
                        className="w-full rounded-xl border border-[#E7E0D6] bg-white px-2.5 py-1.5 font-mono text-xs text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-[#57534E]">
                    Click <strong>Publish Live Changes</strong> after adjusting. In <strong>Auto by Date</strong> mode, the portal opens and closes automatically on the selected IST dates.
                  </p>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF8F5] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-heading text-sm font-bold text-[#1C1917]">
                  Registration Fee Tier (Early vs Regular)
                </h4>
                <p className="text-[11px] text-[#57534E]">
                  Auto switches from Early to Regular after <strong>{config.earlyDeadline}</strong>, or override manually.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold border ${
                    (config.feeTierMode || 'auto') === 'regular'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {(config.feeTierMode || 'auto') === 'early'
                    ? 'Early Fee (Forced)'
                    : (config.feeTierMode || 'auto') === 'regular'
                    ? 'Regular Fee (Forced)'
                    : 'Auto by Early Date'}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveSection('fees')}
                  className="rounded-lg border border-[#E7E0D6] bg-white px-2.5 py-1 text-[11px] font-mono font-bold text-[#7B1123] hover:border-[#7B1123]/40 cursor-pointer"
                >
                  Edit Prices &rarr;
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'auto' as const, label: 'Auto by Date', activeCls: 'bg-[#7B1123] text-white border-[#7B1123]' },
                  { id: 'early' as const, label: 'Early Fee', activeCls: 'bg-emerald-600 text-white border-emerald-600' },
                  { id: 'regular' as const, label: 'Regular / Late Fee', activeCls: 'bg-amber-600 text-white border-amber-600' },
                ] as const
              ).map((opt) => {
                const current = config.feeTierMode || 'auto';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setConfig((c) => ({ ...c, feeTierMode: opt.id }))}
                    className={`rounded-xl px-3 py-2 text-xs font-bold border transition-all cursor-pointer ${
                      current === opt.id
                        ? opt.activeCls
                        : 'bg-white text-[#57534E] border-[#E7E0D6] hover:border-[#7B1123]/40'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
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
        <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF8F5] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="inline-flex items-center gap-2 font-heading text-sm font-bold text-[#1C1917]">
            <CreditCard className="h-4 w-4 text-[#7B1123]" />
            <span>Registration Fees, Deadlines &amp; Payment Details</span>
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

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 rounded-xl border border-[#E7E0D6] bg-white p-3">
          <div>
            <label className="block text-[9px] font-mono uppercase text-[#78716C] mb-1">UPI ID</label>
            <input
              type="text"
              value={config.upiId}
              onChange={(e) => setConfig((c) => ({ ...c, upiId: e.target.value }))}
              className="w-full rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-2.5 py-1.5 font-mono text-xs font-bold text-[#7B1123]"
            />
          </div>
          <div>
            <label className="block text-[9px] font-mono uppercase text-[#78716C] mb-1">Account Name</label>
            <input
              type="text"
              value={config.bankAccountName}
              onChange={(e) => setConfig((c) => ({ ...c, bankAccountName: e.target.value }))}
              className="w-full rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-2.5 py-1.5 text-xs text-[#1C1917]"
            />
          </div>
          <div>
            <label className="block text-[9px] font-mono uppercase text-[#78716C] mb-1">Bank &amp; Branch</label>
            <input
              type="text"
              value={config.bankBranch}
              onChange={(e) => setConfig((c) => ({ ...c, bankBranch: e.target.value }))}
              className="w-full rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-2.5 py-1.5 text-xs text-[#1C1917]"
            />
          </div>
          <div>
            <label className="block text-[9px] font-mono uppercase text-[#78716C] mb-1">IFSC Code</label>
            <input
              type="text"
              value={config.bankIfsc}
              onChange={(e) => setConfig((c) => ({ ...c, bankIfsc: e.target.value }))}
              className="w-full rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-2.5 py-1.5 font-mono text-xs font-bold text-[#1C1917]"
            />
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

      {/* 5. Research Tracks (T1-T8) */}
      {activeSection === 'tracks' && (
        <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF8F5] p-5 space-y-3">
          <h4 className="inline-flex items-center gap-2 font-heading text-sm font-bold text-[#1C1917]">
            <Layers className="h-4 w-4 text-[#7B1123]" />
            <span>Conference Research Tracks (T1–T8)</span>
          </h4>
          <div className="space-y-3">
            {config.tracks.map((tr, idx) => (
              <div key={tr.id} className="rounded-xl border border-[#E7E0D6] bg-white p-3.5 space-y-2">
                <div className="grid gap-2.5 sm:grid-cols-12 items-center">
                  <div className="sm:col-span-1">
                    <span className="inline-flex rounded-lg bg-[#7B1123] px-2 py-1 font-mono text-xs font-bold text-white">
                      {tr.code}
                    </span>
                  </div>
                  <div className="sm:col-span-5">
                    <input
                      type="text"
                      value={tr.title}
                      onChange={(e) => {
                        const next = [...config.tracks];
                        next[idx] = { ...next[idx], title: e.target.value };
                        setConfig((c) => ({ ...c, tracks: next }));
                      }}
                      className="w-full rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-bold text-[#1C1917]"
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <input
                      type="text"
                      value={tr.tagline}
                      onChange={(e) => {
                        const next = [...config.tracks];
                        next[idx] = { ...next[idx], tagline: e.target.value };
                        setConfig((c) => ({ ...c, tracks: next }));
                      }}
                      className="w-full rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-2.5 py-1.5 text-xs text-[#57534E]"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  value={tr.topicsText}
                  onChange={(e) => {
                    const next = [...config.tracks];
                    next[idx] = { ...next[idx], topicsText: e.target.value };
                    setConfig((c) => ({ ...c, tracks: next }));
                  }}
                  placeholder="Comma-separated topics..."
                  className="w-full rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-2.5 py-1.5 text-[11px] font-mono text-[#57534E]"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. Committees & Convenor */}
      {activeSection === 'committees' && (
        <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF8F5] p-5 space-y-3">
          <h4 className="inline-flex items-center gap-2 font-heading text-sm font-bold text-[#1C1917]">
            <Users className="h-4 w-4 text-[#7B1123]" />
            <span>Patrons, Leadership &amp; Conference Convenor</span>
          </h4>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { label: 'Chief Patron Name', key: 'chiefPatronName' as const },
              { label: 'Chief Patron Designation', key: 'chiefPatronDesignation' as const },
              { label: 'Patron Name', key: 'patronName' as const },
              { label: 'Patron Designation', key: 'patronDesignation' as const },
              { label: 'Co-Patron Name', key: 'coPatronName' as const },
              { label: 'Co-Patron Designation', key: 'coPatronDesignation' as const },
              { label: 'Conference Convenor Name', key: 'convenorName' as const },
              { label: 'Convenor Title / Dept', key: 'convenorTitle' as const },
            ].map((field) => (
              <div key={field.key}>
                <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
                  {field.label}
                </label>
                <input
                  type="text"
                  value={config[field.key]}
                  onChange={(e) => setConfig((c) => ({ ...c, [field.key]: e.target.value }))}
                  className="w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs text-[#1C1917]"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. Venue & Host Institution */}
      {activeSection === 'venue' && (
        <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF8F5] p-5 space-y-3">
          <h4 className="inline-flex items-center gap-2 font-heading text-sm font-bold text-[#1C1917]">
            <MapPin className="h-4 w-4 text-[#7B1123]" />
            <span>Venue &amp; Host Institution Details</span>
          </h4>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
                Host Institution Name
              </label>
              <input
                type="text"
                value={config.hostName}
                onChange={(e) => setConfig((c) => ({ ...c, hostName: e.target.value }))}
                className="w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs text-[#1C1917]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
                Location Summary
              </label>
              <input
                type="text"
                value={config.hostLocation}
                onChange={(e) => setConfig((c) => ({ ...c, hostLocation: e.target.value }))}
                className="w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs text-[#1C1917]"
              />
            </div>
          </div>
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
              Full Campus Address
            </label>
            <input
              type="text"
              value={config.hostFullAddress}
              onChange={(e) => setConfig((c) => ({ ...c, hostFullAddress: e.target.value }))}
              className="w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs text-[#1C1917]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
              Campus Description
            </label>
            <textarea
              rows={3}
              value={config.hostDescription}
              onChange={(e) => setConfig((c) => ({ ...c, hostDescription: e.target.value }))}
              className="w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs text-[#1C1917]"
            />
          </div>
        </div>
      )}

      {/* 8. Submission & Review Guidelines */}
      {activeSection === 'submission' && (
        <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF8F5] p-5 space-y-3">
          <h4 className="inline-flex items-center gap-2 font-heading text-sm font-bold text-[#1C1917]">
            <FileText className="h-4 w-4 text-[#7B1123]" />
            <span>Paper Submission &amp; Peer-Review Policy</span>
          </h4>
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
              Manuscript Formatting &amp; Submission Note
            </label>
            <textarea
              rows={3}
              value={config.submissionNote}
              onChange={(e) => setConfig((c) => ({ ...c, submissionNote: e.target.value }))}
              className="w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs text-[#1C1917]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1">
              Plagiarism / Similarity Threshold
            </label>
            <input
              type="text"
              value={config.plagiarismLimit}
              onChange={(e) => setConfig((c) => ({ ...c, plagiarismLimit: e.target.value }))}
              className="w-full rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs text-[#1C1917]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
