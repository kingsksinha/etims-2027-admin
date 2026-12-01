import { useState, useMemo } from 'react';
import { QrCode, CheckCircle2, AlertCircle, UserCheck } from 'lucide-react';
import type { StoredDelegate } from '../types';

interface CheckInScannerProps {
  delegates: StoredDelegate[];
  onCheckIn: (delegateId: string, day: 'day1' | 'day2', value: boolean) => void;
}

export default function CheckInScanner({ delegates, onCheckIn }: CheckInScannerProps) {
  const [scanInput, setScanInput] = useState('');

  // Extract Pass ID whether volunteer enters raw ID or pastes scanned QR payload text
  const extractedId = useMemo(() => {
    const raw = scanInput.trim().toUpperCase();
    if (!raw) return '';
    const match = raw.match(/ETIMS27-[A-Z0-9]+-[0-9]{4}/);
    return match ? match[0] : raw;
  }, [scanInput]);

  const matchedDelegate = useMemo(() => {
    if (!extractedId) return null;
    return (
      delegates.find(
        (d) =>
          d.delegateId.toUpperCase() === extractedId ||
          (d.utrNumber && d.utrNumber.toUpperCase() === extractedId)
      ) || null
    );
  }, [delegates, extractedId]);

  const day1Count = delegates.filter((d) => d.checkedInDay1).length;
  const day2Count = delegates.filter((d) => d.checkedInDay2).length;

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E7E0D6] pb-4">
        <div>
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#7B1123] block">
            Event-Day Desk Verification (23–24 July 2027)
          </span>
          <h3 className="font-heading text-lg font-bold text-[#1C1917] mt-0.5">
            Delegate Pass Verifier &amp; Kit Check-In
          </h3>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="rounded-lg bg-[#FAF8F5] border border-[#E7E0D6] px-3 py-1.5 font-bold text-[#7B1123]">
            Day 1 Checked-In: {day1Count}
          </span>
          <span className="rounded-lg bg-[#FAF8F5] border border-[#E7E0D6] px-3 py-1.5 font-bold text-[#8C6D1F]">
            Day 2 Checked-In: {day2Count}
          </span>
        </div>
      </div>

      <div className="max-w-xl space-y-2">
        <label className="block text-xs font-mono font-bold uppercase text-[#57534E]">
          Paste Scanned QR Text or Type Pass ID / 12-Char UTR:
        </label>
        <div className="relative">
          <QrCode className="h-4 w-4 text-[#7B1123] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={scanInput}
            onChange={(e) => setScanInput(e.target.value)}
            placeholder="e.g. ETIMS27-FAC-3041 or paste full QR string"
            className="w-full rounded-xl border border-[#BF982E]/50 bg-[#FAF8F5] pl-10 pr-4 py-3 font-mono text-xs font-bold text-[#1C1917] focus:border-[#7B1123] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {extractedId && !matchedDelegate && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <AlertCircle className="h-4 w-4 text-amber-700 shrink-0" />
          <span>No delegate record found matching <strong>{extractedId}</strong>.</span>
        </div>
      )}

      {matchedDelegate && (
        <div className="rounded-2xl border-2 border-[#BF982E]/60 bg-[#FAF8F5] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="font-mono text-xs font-bold text-[#7B1123]">{matchedDelegate.delegateId}</span>
              <h4 className="font-heading text-xl font-black text-[#1C1917] mt-0.5">
                {matchedDelegate.fullName}
              </h4>
              <p className="text-xs text-[#57534E]">
                {matchedDelegate.institution} &bull; {matchedDelegate.category} ({matchedDelegate.feeAmount})
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-mono font-bold border ${
                matchedDelegate.utrVerified
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{matchedDelegate.utrVerified ? 'UTR Verified' : 'Pending Finance Check'}</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E7E0D6]">
            <button
              type="button"
              onClick={() =>
                onCheckIn(matchedDelegate.delegateId, 'day1', !matchedDelegate.checkedInDay1)
              }
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold border cursor-pointer transition-all ${
                matchedDelegate.checkedInDay1
                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                  : 'bg-white text-[#1C1917] border-[#E7E0D6] hover:border-[#7B1123]'
              }`}
            >
              <UserCheck className="h-4 w-4" />
              <span>{matchedDelegate.checkedInDay1 ? 'Day 1 Checked In (23 Jul)' : 'Mark Day 1 Check-In'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onCheckIn(matchedDelegate.delegateId, 'day2', !matchedDelegate.checkedInDay2)
              }
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold border cursor-pointer transition-all ${
                matchedDelegate.checkedInDay2
                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                  : 'bg-white text-[#1C1917] border-[#E7E0D6] hover:border-[#7B1123]'
              }`}
            >
              <UserCheck className="h-4 w-4" />
              <span>{matchedDelegate.checkedInDay2 ? 'Day 2 Checked In (24 Jul)' : 'Mark Day 2 Check-In'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
