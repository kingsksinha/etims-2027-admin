import WorkspaceSearch, { type RecordSearch } from './WorkspaceSearch';
import { useEffect, useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  Users,
  FileText,
  Award,
  QrCode,
  Globe,
  History,
  Megaphone,
  Menu,
  X,
  RefreshCw,
  FileSpreadsheet,
  ExternalLink,
  LogOut,
  UserCog,
} from 'lucide-react';
import type { SessionUsageStats } from '../utils/apiGuard';

export type DashboardView =
  | 'overview'
  | 'delegates'
  | 'submissions'
  | 'checkin'
  | 'certificates'
  | 'cms'
  | 'broadcast'
  | 'faculty'
  | 'audit';

interface DashboardLayoutProps extends RecordSearch {
  activeView: DashboardView;
  onSelectView: (view: DashboardView) => void;
  isReviewer: boolean;
  isSuperAdmin: boolean;
  allowedViews: DashboardView[];
  userEmail: string;
  delegatesCount: number;
  pendingUtrCount: number;
  submissionsCount: number;
  auditCount: number;
  failedEmailCount?: number;
  cloudSynced: boolean;
  usageStats: SessionUsageStats;
  syncing: boolean;
  lastSyncedAt: string | null;
  onRefresh: () => void;
  onExportCsv: () => void;
  onLogout: () => void;
  children: ReactNode;
}

const VIEW_META: Record<DashboardView, { title: string; subtitle: string }> = {
  overview: {
    title: 'Overview',
    subtitle: 'ETIMS 2027 · NSIT Bihta, Patna',
  },
  delegates: {
    title: 'Delegates & Finance',
    subtitle: 'Registrations, payments and receipts',
  },
  submissions: {
    title: 'Manuscripts',
    subtitle: 'Papers, review stages and decisions',
  },
  certificates: {title:'Certificate Management',subtitle:'Review, issue and verify participation certificates'},
  checkin: {
    title: 'QR Check-In Desk',
    subtitle: 'Scan passes and record attendance',
  },
  cms: {
    title: 'Website CMS',
    subtitle: 'Publish live updates to the public ETIMS 2027 conference portal',
  },
  broadcast: {
    title: 'Broadcast Notifications',
    subtitle: 'Email selected conference participants',
  },
  faculty: {
    title: 'Faculty Access',
    subtitle: 'Super Admin control for delegating faculty portal permissions',
  },
  audit: {
    title: 'Activity Audit Log',
    subtitle: 'Workspace history and email delivery',
  },
};

export default function DashboardLayout({
  delegates, submissions, openRecord,
  activeView,
  onSelectView,
  isReviewer,
  isSuperAdmin,
  allowedViews,
  userEmail,
  delegatesCount,
  pendingUtrCount,
  submissionsCount,
  auditCount,
  failedEmailCount = 0,
  cloudSynced,
  usageStats,
  syncing,
  lastSyncedAt,
  onRefresh,
  onExportCsv,
  onLogout,
  children,
}: DashboardLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(()=>{
    window.scrollTo(0,0);
  },[activeView]);
  useEffect(()=>{
    if(!mobileOpen)return;
    const close=(e:KeyboardEvent)=>{if(e.key==='Escape')setMobileOpen(false)};
    const desktop=window.matchMedia('(min-width:1024px)');
    const resize=()=>{if(desktop.matches)setMobileOpen(false)};
    desktop.addEventListener('change',resize);
    const old=document.body.style.overflow;
    document.body.style.overflow='hidden';
    window.addEventListener('keydown',close);
    document.querySelector<HTMLButtonElement>('[aria-hidden="false"] button[aria-label="Close navigation menu"]')?.focus();
    return ()=>{
      desktop.removeEventListener('change',resize);
      document.body.style.overflow=old;
      window.removeEventListener('keydown',close);
    };
  },[mobileOpen]);
  const allNavItems: Array<{
    id: DashboardView;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number | string;
    badgeTone?: 'amber' | 'red' | 'neutral';
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    {
      id: 'delegates',
      label: 'Delegates',
      icon: Users,
      badge: pendingUtrCount > 0 ? pendingUtrCount : delegatesCount,
      badgeTone: pendingUtrCount > 0 ? 'amber' : 'neutral',
    },
    {
      id: 'submissions',
      label: 'Manuscripts',
      icon: FileText,
      badge: submissionsCount,
      badgeTone: 'neutral',
    },
    {
      id: 'checkin',
      label: 'QR Check-In Desk',
      icon: QrCode,
    },
    {id:'certificates',label:'Certificate Management',icon:Award},
    {
      id: 'cms',
      label: 'Website CMS',
      icon: Globe,
    },
    {
      id: 'broadcast',
      label: 'Broadcast Notifications',
      icon: Megaphone,
    },
    {
      id: 'faculty',
      label: 'Faculty Access',
      icon: UserCog,
    },
    {
      id: 'audit',
      label: 'Activity Audit Log',
      icon: History,
      badge: failedEmailCount > 0 ? `${failedEmailCount} failed` : auditCount,
      badgeTone: failedEmailCount > 0 ? 'red' : 'neutral',
    },
  ];

  const navItems = allNavItems.filter((item) => {
    if (item.id === 'faculty') return isSuperAdmin;
    return allowedViews.includes(item.id);
  });

  const handleNavClick = (view: DashboardView) => {
    onSelectView(view);
    setMobileOpen(false);
  };

  const currentMeta = VIEW_META[activeView] || VIEW_META.overview;

  const sidebarContent = (
    <div className="desk-rail flex h-full flex-col bg-white text-[#1C1917] select-none">
      {/* Crest & Role Header */}
      <div className="flex items-center justify-between gap-2.5 border-b border-[#E7E0D6] px-4 py-4 bg-gradient-to-b from-[#FAF8F5] to-white">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white border border-[#BF982E]/55 p-1 shadow-xs">
            <img
              src="/assets/etims-logo.png"
              alt="ETIMS 2027 Logo"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-heading text-[15px] font-black tracking-tight text-[#1C1917] leading-none">
                ETIMS 2027
              </span>
            </div>
            <span className="inline-flex items-center rounded-full bg-[#7B1123]/8 border border-[#7B1123]/20 px-2 py-0.5 text-[9.5px] font-mono font-bold uppercase tracking-wide text-[#7B1123] mt-1">
              {isSuperAdmin ? 'Super Admin' : isReviewer ? 'TPC Reviewer' : 'Faculty Access'}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-[#57534E] hover:bg-[#FAF8F5] hover:text-[#1C1917] cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Admin sections" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        <span className="px-3 pb-1.5 block text-[10px] font-mono font-bold uppercase tracking-wider text-[#78716C]">
          Workspace
        </span>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#7B1123] text-white shadow-sm'
                  : 'text-[#44403C] hover:bg-[#FAF8F5] hover:text-[#7B1123]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-[#F3D993]' : 'text-[#78716C]'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-mono font-bold ${
                    item.badgeTone === 'red'
                      ? 'bg-red-600 text-white'
                      : item.badgeTone === 'amber'
                      ? 'bg-amber-400 text-[#1C1917]'
                      : isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-[#FAF8F5] border border-[#E7E0D6] text-[#57534E]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Sidebar Footer: Consolidated Event/System Card & User Profile Bar */}
      <div className="border-t border-[#E7E0D6] p-3.5 space-y-2.5 bg-[#FAF8F5]/70">
        <div className="rounded-xl border border-[#BF982E]/35 bg-white px-3 py-2.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#7B1123]">
              NSIT Bihta, Patna
            </span>
            <span className="text-[10px] font-mono text-[#57534E]">23–24 Jul &apos;27</span>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E7E0D6]/70 text-[10px] font-mono text-[#57534E]">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#1C1917]">
              <span className={`h-2 w-2 rounded-full ${cloudSynced ? 'bg-emerald-500' : 'bg-amber-400'}`} />
              <span>{cloudSynced ? 'KV Live' : 'Local'}</span>
            </span>
            <span title="KV commands used this session">~{usageStats.estimatedCommands} cmds</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#E7E0D6] px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#7B1123]/10 text-[#7B1123] font-heading text-xs font-black uppercase">
              {userEmail.slice(0, 1)}
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] font-mono uppercase tracking-wider text-[#78716C]">
                Signed in as
              </span>
              <span className="block text-[11px] font-semibold text-[#1C1917] truncate" title={userEmail}>
                {userEmail}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign Out"
            aria-label="Sign Out"
            className="shrink-0 rounded-lg p-1.5 text-[#57534E] hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="desk-shell min-h-screen bg-[#FAF8F5] text-[#1C1917] flex">
      {/* Desktop Fixed Sidebar (240px) */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-30 w-60 border-r border-[#E7E0D6] bg-white">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer (<1024px) */}
      <div
        className={`lg:hidden fixed inset-0 z-50 transition-opacity duration-200 ${
          mobileOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
        inert={!mobileOpen} aria-hidden={!mobileOpen}
      >
        <div
          className="fixed inset-0 bg-[#1C1917]/50 backdrop-blur-xs"
          onClick={() => setMobileOpen(false)}
        />
        <aside
          className={`fixed inset-y-0 left-0 z-50 w-64 shadow-2xl transform transition-transform duration-200 ease-out ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {sidebarContent}
        </aside>
      </div>

      {/* Main Content Area */}
      <div inert={mobileOpen} className="desk-body flex-1 flex flex-col min-w-0 lg:pl-60">
        {/* Sticky Topbar (64px) */}
        <header className="sticky top-0 z-20 h-16 border-b border-[#E7E0D6] bg-white/95 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-2 text-[#1C1917] hover:border-[#7B1123] cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="font-heading text-xl font-black">{currentMeta.title}</h1>
              <p className="desk-sub">{currentMeta.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <WorkspaceSearch sections={navItems} navigate={handleNavClick} delegates={delegates}
              submissions={submissions} openRecord={openRecord}/>
            {lastSyncedAt && (
              <span className="hidden xl:inline text-[11px] font-mono text-[#78716C] mr-1">
                Synced {lastSyncedAt}
              </span>
            )}
            <button
              type="button"
              aria-label="Sync now" title={lastSyncedAt?'Last synced '+lastSyncedAt:'Sync now'} onClick={onRefresh}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] hover:border-[#7B1123] px-3 py-2 text-xs font-bold text-[#1C1917] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin text-[#7B1123]' : ''}`} />
              <span className="hidden sm:inline">{syncing ? 'Syncing...' : 'Sync Now'}</span>
            </button>
            <button
              type="button"
              aria-label="Export Excel" title="Export Excel" onClick={onExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#7B1123] bg-white hover:bg-[#7B1123] hover:text-white px-3 py-2 text-xs font-bold text-[#7B1123] transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{isReviewer ? 'Manuscripts Excel' : 'Export Excel'}</span>
            </button>
            <a
              aria-label="View live site" title="View live site" href="https://etims--2027.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7B1123] hover:bg-[#5C1324] px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors"
            >
              <span className="hidden md:inline">View Live Site</span>
              <ExternalLink className="h-3.5 w-3.5 text-[#F3D993]" />
            </a>
          </div>
        </header>

        {/* Active Workspace View */}
        <main data-view={activeView} className="flex-1 p-4 sm:p-6 lg:p-8 pb-24">
          <div className="mx-auto max-w-7xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
