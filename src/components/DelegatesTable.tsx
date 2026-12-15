import { useState, useMemo, useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Mail, Printer, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { sendDelegatePassEmail } from '../utils/apiClient';
import { printDelegatePass, printDelegateIdCard } from '../utils/printPass';
import { normalizeUtr } from '../utils/utrDedup';
import TableCheckbox from './TableCheckbox';
import type { StoredDelegate } from '../types';

type DelegateFilter = 'All' | 'Verified' | 'Pending UTR' | 'Email Verified' | 'Accommodation requested';

const DELEGATE_FILTERS: { label: DelegateFilter; param: string }[] = [
  { label: 'All', param: 'all' },
  { label: 'Verified', param: 'verified' },
  { label: 'Pending UTR', param: 'pending' },
  { label: 'Email Verified', param: 'email-verified' },
  { label: 'Accommodation requested', param: 'accommodation' },
];

function getInitialDelegateFilter(): DelegateFilter {
  if (typeof window === 'undefined') return 'All';
  const param = new URLSearchParams(window.location.search).get('filter')?.toLowerCase();
  return DELEGATE_FILTERS.find((f) => f.param === param)?.label || 'All';
}

interface DelegatesTableProps {
  delegates: StoredDelegate[];
  duplicateUtrMap: Map<string, string[]>;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: (visibleIds: string[]) => void;
  onClearSelection: () => void;
  onToggleUtr: (del: StoredDelegate, current: boolean) => void;
  onSelectRow: (del: StoredDelegate) => void;
  onDeleteRow: (del: StoredDelegate) => void;
}

export default function DelegatesTable({
  delegates,
  duplicateUtrMap,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onClearSelection,
  onToggleUtr,
  onSelectRow,
  onDeleteRow,
}: DelegatesTableProps) {
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<DelegateFilter>(getInitialDelegateFilter);
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);
  const { addToast } = useToast();

  useEffect(() => {
    const url = new URL(window.location.href);
    const param = DELEGATE_FILTERS.find((f) => f.label === activeFilter)?.param;
    if (!param || activeFilter === 'All') {
      url.searchParams.delete('filter');
    } else {
      url.searchParams.set('filter', param);
    }
    window.history.replaceState({}, '', url.toString());
  }, [activeFilter]);

  const counts = useMemo(() => {
    let verified = 0;
    let pending = 0;
    let emailVerified = 0;
    for (const d of delegates) {
      if (d.utrVerified) verified += 1;
      else pending += 1;
      if (d.emailVerified) emailVerified += 1;
    }
    return {
      All: delegates.length,
      Verified: verified,
      'Pending UTR': pending,
      'Email Verified': emailVerified,
      'Accommodation requested': delegates.filter(d => d.accommodationRequested === true).length,
    };
  }, [delegates]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return delegates.filter((d) => {
      const isVerified = Boolean(d.utrVerified);
      if (activeFilter === 'Verified' && !isVerified) return false;
      if (activeFilter === 'Pending UTR' && isVerified) return false;
      if (activeFilter === 'Email Verified' && !d.emailVerified) return false;
      if (activeFilter === 'Accommodation requested' && d.accommodationRequested !== true) return false;
      if (!q) return true;
      return (
        d.delegateId.toLowerCase().includes(q) ||
        d.fullName.toLowerCase().includes(q) ||
        d.institution.toLowerCase().includes(q) ||
        (d.utrNumber || '').toLowerCase().includes(q)
      );
    });
  }, [delegates, query, activeFilter]);

  const visibleIds = useMemo(() => filtered.map((d) => d.delegateId), [filtered]);
  const selectedVisibleCount = visibleIds.filter((id) => selectedIds.has(id)).length;
  const allVisibleSelected = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;
  const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected;

  const handleFilterChange = (next: DelegateFilter) => {
    setActiveFilter(next);
    onClearSelection();
  };

  const handleSearchChange = (value: string) => {
    setQuery(value);
    onClearSelection();
  };

  return (
    <div className="space-y-4">
      <div className="px-5 pt-4 space-y-3">
        <div className="relative max-w-sm">
          <Search className="h-3.5 w-3.5 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Search Pass ID, name, or 12-char UTR..."
            aria-label="Search delegates"
            className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] pl-8 pr-3 py-2 text-xs text-[#1C1917] focus:border-[#7B1123] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter delegates">
          {DELEGATE_FILTERS.map(({ label }) => {
            const active = activeFilter === label;
            return (
              <button
                key={label}
                type="button"
                onClick={() => handleFilterChange(label)}
                aria-pressed={active}
                className={`rounded-full px-3 py-1.5 text-xs font-bold border transition-all cursor-pointer ${
                  active
                    ? 'bg-[#7B1123] text-white border-[#7B1123]'
                    : 'bg-white text-[#57534E] border-[#E7E0D6] hover:border-[#7B1123]/40'
                }`}
              >
                {label} ({counts[label]})
              </button>
            );
          })}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="desk-records w-full text-left text-xs border-collapse">
          <thead className="bg-[#FAF8F5] text-[#57534E] font-mono uppercase text-[10px] border-y border-[#E7E0D6]">
            <tr>
              <th className="pl-5 pr-2 py-3 w-10">
                <TableCheckbox
                  checked={allVisibleSelected}
                  indeterminate={someVisibleSelected}
                  onChange={() => onToggleSelectAll(visibleIds)}
                  ariaLabel="Select all visible delegates"
                />
              </th>
              <th className="px-4 py-3">Delegate ID</th>
              <th className="px-4 py-3">Delegate &amp; Institution</th>
              <th className="px-4 py-3">Email OTP</th>
              <th className="px-4 py-3">Category &amp; Fee</th>
              <th className="px-4 py-3">UTR / Payment Check</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E0D6]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-xs text-[#57534E]">
                  No delegate registrations match your filter.
                </td>
              </tr>
            ) : (
              filtered.map((del) => {
                const isVerified = Boolean(del.utrVerified);
                const isSelected = selectedIds.has(del.delegateId);
                const normUtr = normalizeUtr(del.utrNumber);
                const sharedIds = normUtr ? duplicateUtrMap.get(normUtr) : undefined;
                const isDuplicate = Boolean(sharedIds && sharedIds.length > 1);

                return (
                  <tr
                    key={del.delegateId}
                    onClick={() => onSelectRow(del)}
                    className={`cursor-pointer transition-colors ${
                      isDuplicate
                        ? 'bg-amber-50/50 hover:bg-amber-50/80'
                        : isSelected
                        ? 'bg-[#7B1123]/[0.04]'
                        : 'hover:bg-[#FAF8F5]/80'
                    }`}
                  >
                    <td className="pl-5 pr-2 py-3.5" onClick={(e) => e.stopPropagation()}>
                      <TableCheckbox
                        checked={isSelected}
                        onChange={() => onToggleSelect(del.delegateId)}
                        ariaLabel={`Select delegate ${del.fullName}`}
                      />
                    </td>
                    <td className="px-4 py-3.5 font-mono font-bold text-[#7B1123] whitespace-nowrap">
                      {del.delegateId}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-[#1C1917]">{del.fullName}</div>
                      <div className="text-[11px] text-[#57534E]">{del.institution}</div>
                      <div className="text-[11px] text-[#69142a]">
                        Accommodation · {del.accommodationRequested == null ? 'No response' : del.accommodationRequested ? 'Requested' : 'Not needed'}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {del.emailVerified ? (
                        <span
                          title={del.emailVerifiedAt ? `Verified at ${del.emailVerifiedAt}` : 'Email OTP verified'}
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-mono font-bold text-emerald-700"
                        >
                          <ShieldCheck className="h-3 w-3" />
                          <span>Verified</span>
                        </span>
                      ) : (
                        <span
                          title="Pre-OTP record"
                          className="inline-flex items-center gap-1 rounded-full bg-zinc-100 border border-zinc-200 px-2.5 py-0.5 text-[10px] font-mono font-bold text-zinc-500"
                        >
                          <span>Legacy</span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-[#1C1917]">{del.feeAmount}</div>
                      <div className="text-[11px] text-[#57534E]">{del.badge}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#1C1917]">
                          <span>{del.utrNumber ? `UTR: ${del.utrNumber}` : del.paymentMode}</span>
                          {del.paymentMode?.toLowerCase().includes('desk') && (
                            <span className="inline-flex items-center rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[9px] font-mono font-bold text-amber-800">
                              Cash Payment
                            </span>
                          )}
                          {del.payerName && (
                            <span className="font-sans text-[10px] font-medium text-[#57534E] truncate max-w-[140px]" title={`Payer: ${del.payerName}`}>
                              ({del.payerName})
                            </span>
                          )}
                          {del.hasPaymentProof && (
                            <span
                              title={`Payment proof attached: ${del.paymentProofName || 'screenshot'}`}
                              className="inline-flex items-center rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[9px] font-mono font-bold text-emerald-700"
                            >
                              Proof
                            </span>
                          )}
                          {isDuplicate && sharedIds && (
                            <span
                              className="relative inline-flex items-center group"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                aria-label="Possible duplicate payment — verify manually"
                                className="text-amber-500 hover:text-amber-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded cursor-help"
                              >
                                <AlertTriangle className="h-3.5 w-3.5" />
                              </button>
                              <span
                                role="tooltip"
                                className="pointer-events-none hidden group-hover:block group-focus-within:block absolute left-0 bottom-full mb-1.5 w-60 bg-white border border-amber-300 rounded-lg shadow-lg px-3 py-2 text-xs font-sans font-normal text-[#1C1917] z-50"
                              >
                                <span className="font-bold text-amber-800 block mb-0.5">
                                  Possible duplicate payment — verify manually
                                </span>
                                <span className="text-[11px] text-[#57534E] font-mono break-all">
                                  Shared by: {sharedIds.join(', ')}
                                </span>
                              </span>
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(del.rejectionReason)}
                          title={del.rejectionReason}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleUtr(del, isVerified);
                          }}
                          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10.5px] font-mono font-bold border cursor-pointer transition-all ${
                            isVerified
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {isVerified ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              <span>
                                {del.paymentMode?.toLowerCase().includes('desk')
                                  ? 'Desk Paid & Verified'
                                  : 'UTR Verified'}
                              </span>
                            </>
                          ) : (
                            <>
                              <Clock className="h-3 w-3" />
                              <span>
                                {del.paymentMode?.toLowerCase().includes('desk')
                                  ? 'Desk Payment Pending'
                                  : del.rejectionReason ? 'Correction requested' : 'Pending Check'}
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={sendingEmailId === del.delegateId}
                          onClick={async (e) => {
                            e.stopPropagation();
                            setSendingEmailId(del.delegateId);
                            const res = await sendDelegatePassEmail(del.delegateId);
                            setSendingEmailId(null);
                            addToast(res.message, res.ok ? 'success' : 'error');
                          }}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                            isVerified
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white'
                              : 'border-[#E7E0D6] bg-white text-[#57534E] hover:border-[#7B1123] hover:text-[#7B1123]'
                          }`}
                        >
                          <Mail className="h-3 w-3" />
                          <span>{sendingEmailId === del.delegateId ? 'Sending...' : 'Email Pass'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            printDelegatePass({
                              delegateId: del.delegateId,
                              fullName: del.fullName,
                              email: del.email,
                              phone: del.phone || '',
                              institution: del.institution,
                              category: del.category,
                              badge: del.badge,
                              feeAmount: del.feeAmount,
                              presentationType: del.presentationType,
                              paymentMode: del.paymentMode,
                              utrNumber: del.utrNumber,
                              utrVerified: isVerified,
                              registeredAt: del.registeredAt,
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E7E0D6] bg-white hover:border-[#7B1123] px-2.5 py-1 text-[11px] font-bold text-[#7B1123] cursor-pointer"
                        >
                          <Printer className="h-3 w-3" />
                          <span>Print</span>
                        </button>
                        {del.paymentMode?.toLowerCase().includes('desk') && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              printDelegateIdCard({
                                delegateId: del.delegateId,
                                fullName: del.fullName,
                                institution: del.institution,
                                category: del.category,
                                badge: del.badge,
                                presentationType: del.presentationType,
                                paymentMode: del.paymentMode,
                                utrVerified: isVerified,
                                photoDataUrl: del.photoDataUrl || (del.hasPhoto ? window.location.origin + '/api/file?delegatePhotoId=' + encodeURIComponent(del.delegateId) : undefined),
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#BF982E]/50 bg-[#FAF8F5] hover:bg-[#BF982E]/15 px-2.5 py-1 text-[11px] font-bold text-[#7B1123] cursor-pointer"
                            title="Print Conference I-Card for offline/cash payment"
                          >
                            <Printer className="h-3 w-3 text-[#8C6D1F]" />
                            <span>I-Card</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteRow(del);
                          }}
                          aria-label={`Delete delegate ${del.fullName}`}
                          title="Delete record"
                          className="inline-flex items-center justify-center rounded-lg border border-[#E7E0D6] bg-white hover:border-red-300 hover:bg-red-50 p-1.5 text-[#78716C] hover:text-red-700 cursor-pointer transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
