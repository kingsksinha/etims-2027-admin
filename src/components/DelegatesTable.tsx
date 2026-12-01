import { useState, useMemo } from 'react';
import { CheckCircle2, Clock, Mail, Printer, Search } from 'lucide-react';
import { CONVENOR } from '../utils/constants';
import { printDelegatePass } from '../utils/printPass';
import type { StoredDelegate } from '../types';

export function buildDelegateEmailHref(del: StoredDelegate, isVerified: boolean): string {
  const statusLine = isVerified
    ? 'UTR VERIFIED & PASS CONFIRMED'
    : 'Provisional Pass (Awaiting UTR Verification)';
  const subject = isVerified
    ? `ETIMS 2027 Confirmed Delegate Pass - ${del.delegateId} (UTR Verified)`
    : `ETIMS 2027 Delegate Registration Update - ${del.delegateId}`;
  const body = [
    `Dear ${del.fullName},`,
    '',
    isVerified
      ? 'Greetings from the ETIMS 2027 Organizing Secretariat at NSIT Bihta, Patna! Your registration payment / UTR has been VERIFIED by the Finance Desk, and your Official Delegate Pass is now confirmed.'
      : 'Greetings from the ETIMS 2027 Organizing Secretariat at NSIT Bihta, Patna! Here are your current delegate registration details:',
    '',
    '========================================================================',
    '          ETIMS 2027 - OFFICIAL CONFERENCE DELEGATE PASS',
    '    Netaji Subhas Institute of Technology (NSIT), Bihta, Patna',
    '========================================================================',
    `DELEGATE PASS ID      : ${del.delegateId}`,
    `DELEGATE NAME         : ${del.fullName}`,
    `INSTITUTION           : ${del.institution}`,
    `CATEGORY              : ${del.category} (${del.badge})`,
    `TARIFF AMOUNT         : ${del.feeAmount} (INR)`,
    `PARTICIPATION ROLE    : ${del.presentationType}`,
    `PAYMENT MODE          : ${del.paymentMode}`,
    ...(del.utrNumber ? [`UTR / REF NUMBER      : ${del.utrNumber}`] : []),
    `VERIFICATION STATUS   : ${statusLine}`,
    `CONFERENCE DATES      : 23–24 July 2027 (Physical Mode)`,
    `VENUE                 : NSIT Campus, Amhara, Bihta, Patna, Bihar`,
    '========================================================================',
    '',
    'Warm regards,',
    `${CONVENOR.name} (Conference Convenor)`,
    `Email: ${CONVENOR.email} | Phone: ${CONVENOR.phone}`,
  ].join('\n');

  return `mailto:${encodeURIComponent(del.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

interface DelegatesTableProps {
  delegates: StoredDelegate[];
  onToggleUtr: (del: StoredDelegate, current: boolean) => void;
}

export default function DelegatesTable({ delegates, onToggleUtr }: DelegatesTableProps) {
  const [query, setQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'verified' | 'pending'>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return delegates.filter((d) => {
      const isVerified = Boolean(d.utrVerified);
      if (filterStatus === 'verified' && !isVerified) return false;
      if (filterStatus === 'pending' && isVerified) return false;
      if (!q) return true;
      return (
        d.delegateId.toLowerCase().includes(q) ||
        d.fullName.toLowerCase().includes(q) ||
        d.institution.toLowerCase().includes(q) ||
        (d.utrNumber || '').toLowerCase().includes(q)
      );
    });
  }, [delegates, query, filterStatus]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="h-3.5 w-3.5 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Pass ID, name, or 12-char UTR..."
            className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] pl-8 pr-3 py-2 text-xs text-[#1C1917] focus:border-[#7B1123] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          {(['all', 'pending', 'verified'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilterStatus(status)}
              className={`rounded-lg px-3 py-1.5 font-mono text-[11px] font-bold capitalize cursor-pointer transition-colors ${
                filterStatus === status
                  ? 'bg-[#7B1123] text-white'
                  : 'bg-[#FAF8F5] border border-[#E7E0D6] text-[#57534E] hover:border-[#7B1123]/40'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-[#FAF8F5] text-[#57534E] font-mono uppercase text-[10px] border-y border-[#E7E0D6]">
            <tr>
              <th className="px-5 py-3">Delegate ID</th>
              <th className="px-5 py-3">Delegate &amp; Institution</th>
              <th className="px-5 py-3">Category &amp; Fee</th>
              <th className="px-5 py-3">UTR / Payment Check</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E0D6]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-xs text-[#57534E]">
                  No delegate registrations match your filter.
                </td>
              </tr>
            ) : (
              filtered.map((del) => {
                const isVerified = Boolean(del.utrVerified);
                return (
                  <tr key={del.delegateId} className="hover:bg-[#FAF8F5]/70">
                    <td className="px-5 py-3.5 font-mono font-bold text-[#7B1123] whitespace-nowrap">
                      {del.delegateId}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-[#1C1917]">{del.fullName}</div>
                      <div className="text-[11px] text-[#57534E]">{del.institution}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-[#1C1917]">{del.feeAmount}</div>
                      <div className="text-[11px] text-[#57534E]">{del.badge}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="space-y-1.5">
                        <div className="font-mono text-[11px] font-bold text-[#1C1917]">
                          {del.utrNumber ? `UTR: ${del.utrNumber}` : del.paymentMode}
                        </div>
                        <button
                          type="button"
                          onClick={() => onToggleUtr(del, isVerified)}
                          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10.5px] font-mono font-bold border cursor-pointer transition-all ${
                            isVerified
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {isVerified ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              <span>UTR Verified</span>
                            </>
                          ) : (
                            <>
                              <Clock className="h-3 w-3" />
                              <span>Pending Check</span>
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <a
                          href={buildDelegateEmailHref(del, isVerified)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            isVerified
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white'
                              : 'border-[#E7E0D6] bg-white text-[#57534E] hover:border-[#7B1123] hover:text-[#7B1123]'
                          }`}
                        >
                          <Mail className="h-3 w-3" />
                          <span>Email Pass</span>
                        </a>
                        <button
                          type="button"
                          onClick={() =>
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
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E7E0D6] bg-white hover:border-[#7B1123] px-2.5 py-1 text-[11px] font-bold text-[#7B1123] cursor-pointer"
                        >
                          <Printer className="h-3 w-3" />
                          <span>Print</span>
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
