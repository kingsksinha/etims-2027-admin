import { useState } from 'react';
import { Activity, X } from 'lucide-react';
import type { SessionUsageStats } from '../utils/apiGuard';

const FREE_TIER_MONTHLY_CMDS = 500_000;

interface KvUsageBadgeProps {
  stats: SessionUsageStats;
  monthlyKnownCommands?: number | null;
}

export default function KvUsageBadge({ stats, monthlyKnownCommands = null }: KvUsageBadgeProps) {
  const [open, setOpen] = useState(false);

  const effectiveMonthly = monthlyKnownCommands ?? stats.estimatedCommands;
  const isRed = effectiveMonthly > 480_000;
  const isAmber = !isRed && effectiveMonthly >= 400_000;

  const dotClass = isRed ? 'bg-red-500' : isAmber ? 'bg-amber-500' : 'bg-emerald-500';
  const label = isRed ? 'Near Quota Limit' : isAmber ? 'High KV Usage' : 'Free Tier Safe';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={`Session: ~${stats.estimatedCommands} cmds | Free Tier Limit: 500,000 cmds/mo`}
        aria-label="View Upstash KV usage breakdown"
        className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#E7E0D6] hover:border-[#7B1123]/50 px-2.5 py-0.5 text-[10px] font-mono font-bold text-[#57534E] cursor-pointer transition-colors"
      >
        <span className={`h-2 w-2 rounded-full ${dotClass}`} />
        <span>
          {label} &bull; ~{stats.estimatedCommands} cmds this session
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Upstash KV Usage Breakdown"
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/40 backdrop-blur-xs p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#BF982E]/40 bg-white p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E7E0D6] pb-3">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#7B1123]" />
                <h3 className="font-heading text-base font-bold text-[#1C1917]">
                  KV Quota &amp; Session Usage
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close usage modal"
                className="rounded-lg p-1 text-[#57534E] hover:bg-[#FAF8F5] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-3">
                <span className="text-[10px] font-mono uppercase text-[#57534E] block">Reads (GET)</span>
                <span className="font-heading text-xl font-black text-[#1C1917]">{stats.reads}</span>
              </div>
              <div className="rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-3">
                <span className="text-[10px] font-mono uppercase text-[#57534E] block">Writes (POST)</span>
                <span className="font-heading text-xl font-black text-[#1C1917]">{stats.writes}</span>
              </div>
              <div className="rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-3">
                <span className="text-[10px] font-mono uppercase text-[#57534E] block">Mutations</span>
                <span className="font-heading text-xl font-black text-[#1C1917]">{stats.patches}</span>
              </div>
              <div className="rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-3">
                <span className="text-[10px] font-mono uppercase text-[#57534E] block">Audit Writes</span>
                <span className="font-heading text-xl font-black text-[#1C1917]">{stats.audits}</span>
              </div>
            </div>

            <div className="rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-3.5 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[#57534E]">Estimated session commands</span>
                <strong className="font-mono text-[#7B1123]">~{stats.estimatedCommands}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#57534E]">Upstash Free Tier allowance</span>
                <strong className="font-mono text-[#1C1917]">
                  {FREE_TIER_MONTHLY_CMDS.toLocaleString('en-IN')} / mo
                </strong>
              </div>
            </div>

            <p className="text-[11px] text-[#57534E] leading-relaxed">
              Polling is disabled across both portals. Counts update only on manual cloud refresh or mutations.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
