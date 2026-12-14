import { parseFeeNumeric } from '../utils/etimsWorkbooks';
import { useMemo, useState } from 'react';
import { BarChart3, TrendingUp } from 'lucide-react';
import type { AuditLogEntry, StoredDelegate, StoredSubmission } from '../types';

interface RevenueAnalyticsProps {
  delegates: StoredDelegate[];
  submissions: StoredSubmission[];
  auditEntries: AuditLogEntry[];
}

const CATEGORY_BUCKETS: {
  key: string;
  label: string;
  color: string;
  match: (category: string, badge: string) => boolean;
}[] = [
  {
    key: 'Faculty',
    label: 'Faculty',
    color: '#7A1C2E',
    match: (c, b) => /faculty|academic/i.test(`${c} ${b}`),
  },
  {
    key: 'Industry',
    label: 'Industry',
    color: '#B8860B',
    match: (c, b) => /industry|corporate|delegate/i.test(`${c} ${b}`) && !/faculty|scholar|ug|student|attendee/i.test(`${c} ${b}`),
  },
  {
    key: 'Scholar',
    label: 'Scholar',
    color: '#A44A5B',
    match: (c, b) => /scholar|pg|phd|research/i.test(`${c} ${b}`),
  },
  {
    key: 'UG',
    label: 'UG',
    color: '#8C6D46',
    match: (c, b) => /\bug\b|undergraduate|b\.tech|student/i.test(`${c} ${b}`),
  },
  {
    key: 'Attendee',
    label: 'Attendee',
    color: '#64748B',
    match: () => true,
  },
];

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function RevenueAnalytics({
  delegates,
  submissions,
  auditEntries,
}: RevenueAnalyticsProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const { categoryRows, totalRevenue, verifiedFees } = useMemo(() => {
    const totals = new Map<string, number>();
    const counts = new Map<string, number>();
    for (const bucket of CATEGORY_BUCKETS) {
      totals.set(bucket.key, 0);
      counts.set(bucket.key, 0);
    }

    let grandTotal = 0;
    let verifiedFees = 0;
    for (const del of delegates) {
      const fee = parseFeeNumeric(del.feeAmount);
      grandTotal += fee;
      if(del.utrVerified) verifiedFees += fee;
      const bucket =
        CATEGORY_BUCKETS.find((b) => b.match(del.category || '', del.badge || '')) ||
        CATEGORY_BUCKETS[CATEGORY_BUCKETS.length - 1];
      totals.set(bucket.key, (totals.get(bucket.key) || 0) + fee);
      counts.set(bucket.key, (counts.get(bucket.key) || 0) + 1);
    }

    const rows = CATEGORY_BUCKETS.map((bucket) => {
      const amount = totals.get(bucket.key) || 0;
      const count = counts.get(bucket.key) || 0;
      const pct = grandTotal > 0 ? Math.round((amount / grandTotal) * 100) : 0;
      return {
        ...bucket,
        amount,
        count,
        pct,
      };
    });

    return { categoryRows: rows, totalRevenue: grandTotal, verifiedFees };
  }, [delegates]);

  const { verifiedCount, totalCount, strokeDashoffset, circumference } = useMemo(() => {
    const total = delegates.length;
    const verified = delegates.filter((d) => Boolean(d.utrVerified)).length;
    const radius = 52;
    const circ = 2 * Math.PI * radius;
    const ratio = total > 0 ? verified / total : 0;
    return {
      verifiedCount: verified,
      totalCount: total,
      circumference: circ,
      strokeDashoffset: circ * (1 - ratio),
    };
  }, [delegates]);

  const sparkline = useMemo(() => {
    const now = new Date();
    const dayKeys: { key: string; label: string }[] = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const jsDay = d.getDay(); // 0=Sun..6=Sat
      const monIdx = jsDay === 0 ? 6 : jsDay - 1;
      dayKeys.push({
        key: `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`,
        label: DAY_LABELS[monIdx],
      });
    }

    const counts = new Map<string, number>();
    for (const dk of dayKeys) counts.set(dk.key, 0);

    const parsedDates: Date[] = [];
    for (const entry of auditEntries) {
      if (entry.action === 'submission_received') {
        const dt = new Date(entry.timestamp);
        if (!Number.isNaN(dt.getTime())) parsedDates.push(dt);
      }
    }
    for (const sub of submissions) {
      const dt = new Date(sub.submittedAt);
      if (!Number.isNaN(dt.getTime())) parsedDates.push(dt);
    }

    const distinctDays = new Set<string>();
    for (const dt of parsedDates) {
      const key = `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`;
      distinctDays.add(key);
      if (counts.has(key)) {
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }

    const values = dayKeys.map((dk) => counts.get(dk.key) || 0);
    const maxVal = Math.max(...values, 1);
    const hasEnoughData = distinctDays.size >= 7 || values.some((v) => v > 0 && distinctDays.size >= 2);

    const width = 280;
    const height = 56;
    const padX = 12;
    const padY = 8;
    const usableW = width - padX * 2;
    const usableH = height - padY * 2;

    const coords = values.map((val, idx) => {
      const x = padX + (idx / 6) * usableW;
      const y = height - padY - (val / maxVal) * usableH;
      return { x, y, val, label: dayKeys[idx].label };
    });

    const points = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const areaPath =
      coords.length > 0
        ? `M ${coords[0].x.toFixed(1)},${(height - padY).toFixed(1)} ` +
          coords.map((c) => `L ${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ') +
          ` L ${coords[coords.length - 1].x.toFixed(1)},${(height - padY).toFixed(1)} Z`
        : '';

    return {
      hasEnoughData,
      points,
      areaPath,
      coords,
      labels: dayKeys.map((d) => d.label),
      values,
      width,
      height,
      padY,
    };
  }, [submissions, auditEntries]);

  return (
    <section aria-label="Revenue analytics" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Left Card: Registration fees by category */}
      <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-heading text-base font-bold text-[#1C1917]">Registration fees by category</h2>
          <BarChart3 className="h-4 w-4 text-[#7B1123]" />
        </div>

        {totalRevenue === 0 ? (
          <div className="py-10 text-center text-xs text-[#57534E]">No revenue data yet</div>
        ) : (
          <div className="space-y-3.5">
            {categoryRows.map((row) => (
              <div key={row.key} className="grid grid-cols-[auto_1fr_auto] sm:grid-cols-[96px_1fr_auto] items-center gap-3 text-xs">
                <span className="font-semibold text-[#1C1917] truncate">
                  {row.label} <span className="text-[#78716C] font-normal">&middot; {row.count}</span>
                </span>
                <div className="h-3 w-full rounded-full bg-[#FAF8F5] border border-[#E7E0D6] overflow-hidden">
                  <div
                    className="h-full rounded-full min-w-[8px] transition-all duration-300"
                    style={{
                      width: `${row.amount > 0 ? Math.max((row.amount / totalRevenue) * 100, 3) : 0}%`,
                      backgroundColor: row.color,
                      minWidth: row.amount > 0 ? '8px' : '0px',
                    }}
                  />
                </div>
                <span className="font-mono font-bold text-[#1C1917] whitespace-nowrap text-right">
                  ₹ {row.amount.toLocaleString('en-IN')}{' '}
                  <span className="text-[#57534E] font-normal">({row.pct}%)</span>
                </span>
              </div>
            ))}
          </div>
        )}
        <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-stone-200 pt-4 text-xs text-stone-600">
          <div><dt>Verified fees</dt><dd className="mt-1 text-lg font-bold text-emerald-800">₹ {verifiedFees.toLocaleString('en-IN')}</dd></div>
          <div><dt>Pending fees</dt><dd className="mt-1 text-lg font-bold text-amber-800">₹ {(totalRevenue-verifiedFees).toLocaleString('en-IN')}</dd></div>
        </dl>
      </div>

      {/* Right Card: Verification Rate & Trends */}
      <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-base font-bold text-[#1C1917]">
            Verification Rate &amp; Trends
          </h2>
          <TrendingUp className="h-4 w-4 text-[#BF982E]" />
        </div>

        {/* Top Half: Donut */}
        <div className="flex items-center gap-6">
          <div className="relative h-32 w-32 sm:h-36 sm:w-36 shrink-0">
            <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90" aria-label="UTR verification rate">
              <circle
                cx="64"
                cy="64"
                r="52"
                fill="none"
                stroke="#F5EFE6"
                strokeWidth="14"
              />
              <circle
                cx="64"
                cy="64"
                r="52"
                fill="none"
                stroke="#10B981"
                strokeWidth="14"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-heading text-xl font-black text-[#1C1917]">
                {verifiedCount}/{totalCount}
              </span>
              <span className="text-[10px] font-mono uppercase text-[#57534E]">Verified</span>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              <span className="text-[#57534E]">
                Verified: <strong className="text-[#1C1917]">{verifiedCount}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#F5EFE6] border border-[#E7E0D6]" />
              <span className="text-[#57534E]">
                Pending UTR: <strong className="text-[#1C1917]">{totalCount - verifiedCount}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Half: 7-Day Submission Sparkline */}
        <div className="border-t border-[#E7E0D6] pt-3">
          <div className="text-[10px] font-mono font-bold uppercase text-[#57534E] mb-1.5">
            Submissions (Last 7 Days)
          </div>
          {!sparkline.hasEnoughData ? (
            <div className="py-3 text-center text-xs text-[#57534E]">
              The trend appears after submissions on two different days.
            </div>
          ) : (
            <div className="relative">
              {hoveredIdx !== null && sparkline.coords[hoveredIdx] && (
                <div className="absolute -top-6 right-0 rounded-md bg-[#1C1917] px-2 py-0.5 text-[10px] font-mono font-bold text-white shadow-xs">
                  {sparkline.coords[hoveredIdx].label}: {sparkline.coords[hoveredIdx].val}{' '}
                  {sparkline.coords[hoveredIdx].val === 1 ? 'submission' : 'submissions'}
                </div>
              )}
              <svg
                viewBox={`0 0 ${sparkline.width} ${sparkline.height}`}
                className="w-full h-14 overflow-visible"
                aria-label="7 day submission trend"
              >
                <defs>
                  <linearGradient id="etimsTrendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#7B1123" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#7B1123" stopOpacity="0.0" />
                  </linearGradient>
                </defs>
                {[0.25, 0.55, 0.85].map((ratio) => {
                  const gy = sparkline.padY + (sparkline.height - sparkline.padY * 2) * ratio;
                  return (
                    <line
                      key={ratio}
                      x1={8}
                      x2={sparkline.width - 8}
                      y1={gy}
                      y2={gy}
                      stroke="#E7E0D6"
                      strokeWidth="0.8"
                      strokeDasharray="3 3"
                    />
                  );
                })}
                {sparkline.areaPath && (
                  <path d={sparkline.areaPath} fill="url(#etimsTrendFill)" />
                )}
                <polyline
                  fill="none"
                  stroke="#7B1123"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={sparkline.points}
                />
                {sparkline.coords.map((pt, idx) => (
                  <g key={pt.label + idx}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={hoveredIdx === idx ? 4 : 2.5}
                      fill={hoveredIdx === idx ? '#BF982E' : '#7B1123'}
                      stroke="#FFFFFF"
                      strokeWidth="1.2"
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={10}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />
                  </g>
                ))}
              </svg>
              <div className="grid grid-cols-7 text-center text-[10px] font-mono text-[#78716C] mt-1">
                {sparkline.labels.map((lbl, i) => (
                  <span key={`${lbl}-${i}`}>{lbl}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
