import { useState, useMemo } from 'react';
import { ChevronDown, ChevronUp, Clock, History, Globe, Megaphone, Search, FileSpreadsheet } from 'lucide-react';
import { exportAuditExcel } from '../utils/etimsWorkbooks';
import type { AuditLogEntry } from '../types';

interface AuditLogPanelProps {
  entries: AuditLogEntry[];
  title?: string;
  defaultExpanded?: boolean;
}

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function getBorderColorClass(action: string): string {
  const lower = action.toLowerCase();
  if (lower.includes('broadcast')) {
    return 'border-l-[#7B1123] bg-[#7B1123]/[0.02]';
  }
  if (lower.includes('sign in') || lower.includes('sign out')) {
    return 'border-l-[#7B1123]';
  }
  if (lower.includes('export') || lower.includes('refresh')) {
    return 'border-l-blue-500';
  }
  if (lower.includes('unverified') || lower.includes('review') || lower.includes('pending') || lower.includes('submitted')) {
    return 'border-l-amber-500';
  }
  if (lower.includes('verified') || lower.includes('verify') || lower.includes('accepted')) {
    return 'border-l-emerald-500';
  }
  return 'border-l-[#BF982E]';
}

export default function AuditLogPanel({
  entries,
  title = 'Activity Audit Trail',
  defaultExpanded = false,
}: AuditLogPanelProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.action.toLowerCase().includes(q) ||
        e.actor.toLowerCase().includes(q) ||
        e.targetId.toLowerCase().includes(q) ||
        (e.ip && e.ip.toLowerCase().includes(q)) ||
        (e.detail && e.detail.toLowerCase().includes(q))
    );
  }, [entries, searchQuery]);

  const handleExportAudit = () => {
    exportAuditExcel('ETIMS2027_Audit_Log.xlsx', filteredEntries);
  };

  return (
    <div className="rounded-2xl border border-[#E7E0D6] bg-white shadow-xs overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        aria-controls="audit-log-list"
        className="w-full flex items-center justify-between px-5 py-3.5 text-left hover:bg-[#FAF8F5]/70 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <History className="h-4 w-4 text-[#7B1123]" />
          <span className="font-heading text-sm sm:text-base font-bold text-[#1C1917]">
            {title}
          </span>
          <span className="inline-flex items-center rounded-full bg-[#FAF8F5] border border-[#E7E0D6] px-2.5 py-0.5 text-[11px] font-mono font-bold text-[#57534E]">
            {entries.length}
          </span>
        </div>
        {expanded ? (
          <ChevronUp className="h-4 w-4 text-[#57534E]" />
        ) : (
          <ChevronDown className="h-4 w-4 text-[#57534E]" />
        )}
      </button>

      {expanded && (
        <div id="audit-log-list" className="border-t border-[#E7E0D6]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3 bg-[#FAF8F5] border-b border-[#E7E0D6]">
            <div className="relative flex-1 max-w-md">
              <Search className="h-3.5 w-3.5 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by IP address, user, action, or ID..."
                className="w-full rounded-xl border border-[#E7E0D6] bg-white pl-8 pr-3 py-1.5 text-xs text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={handleExportAudit}
              className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl border border-[#E7E0D6] bg-white hover:border-[#7B1123] px-3 py-1.5 text-[11px] font-bold text-[#7B1123] cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export Log Excel</span>
            </button>
          </div>
          <div className="max-h-[32rem] overflow-y-auto divide-y divide-[#E7E0D6]">
            {filteredEntries.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#57534E]">
                <Clock className="h-4 w-4 text-[#BF982E]" />
                <span>{entries.length === 0 ? 'No activity recorded yet' : 'No matching log entries'}</span>
              </div>
            ) : (
              filteredEntries.map((entry) => (
                <div
                  key={entry.id}
                  className={`border-l-4 ${getBorderColorClass(entry.action)} px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs hover:bg-[#FAF8F5]/60`}
                >
                  <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1">
                    {entry.action === 'BROADCAST_SENT' && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#7B1123] px-1.5 py-0.5 text-[10px] font-mono font-bold text-[#F3D993]">
                        <Megaphone className="h-2.5 w-2.5" />
                        <span>BROADCAST</span>
                      </span>
                    )}
                    <span className="font-bold text-[#1C1917]">{entry.action}</span>
                    {entry.targetId && (
                      <span className="font-mono text-[11px] font-semibold text-[#7B1123] bg-[#7B1123]/[0.06] px-1.5 py-0.5 rounded">
                        {entry.targetId}
                      </span>
                    )}
                    {entry.ip && (
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#1C1917] bg-[#FAF8F5] border border-[#E7E0D6] px-1.5 py-0.5 rounded">
                        <Globe className="h-2.5 w-2.5 text-[#7B1123]" />
                        IP: {entry.ip}
                      </span>
                    )}
                    {entry.detail && (
                      <span className="text-[#57534E] truncate max-w-md">{entry.detail}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[11px] text-[#78716C]">
                    <span className="truncate max-w-[140px]" title={entry.actor}>
                      {entry.actor}
                    </span>
                    <span>&bull;</span>
                    <span className="font-mono whitespace-nowrap" title={entry.timestamp}>
                      {formatRelativeTime(entry.timestamp)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
