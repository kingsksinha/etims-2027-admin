import { useState, useMemo } from 'react';
import { Search } from 'lucide-react';
import { printSubmissionPass } from '../utils/printPass';
import type { ReviewStatus, StoredSubmission } from '../types';

interface ManuscriptsTableProps {
  submissions: StoredSubmission[];
  onCycleStatus: (trackingId: string, current: ReviewStatus) => void;
}

export default function ManuscriptsTable({ submissions, onCycleStatus }: ManuscriptsTableProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return submissions;
    return submissions.filter(
      (s) =>
        s.trackingId.toLowerCase().includes(q) ||
        s.paperTitle.toLowerCase().includes(q) ||
        s.authorName.toLowerCase().includes(q) ||
        s.trackTitle.toLowerCase().includes(q)
    );
  }, [submissions, query]);

  return (
    <div className="space-y-4">
      <div className="px-5 pt-4">
        <div className="relative max-w-sm">
          <Search className="h-3.5 w-3.5 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Tracking ID, title, author, or track..."
            className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] pl-8 pr-3 py-2 text-xs text-[#1C1917] focus:border-[#7B1123] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-[#FAF8F5] text-[#57534E] font-mono uppercase text-[10px] border-y border-[#E7E0D6]">
            <tr>
              <th className="px-5 py-3">Tracking ID</th>
              <th className="px-5 py-3">Paper Title &amp; Track</th>
              <th className="px-5 py-3">Corresponding Author</th>
              <th className="px-5 py-3">Review Stage (Click to Cycle)</th>
              <th className="px-5 py-3 text-right">Pass</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E0D6]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-xs text-[#57534E]">
                  No manuscripts match your search.
                </td>
              </tr>
            ) : (
              filtered.map((sub) => {
                const status: ReviewStatus = sub.reviewStatus || 'Submitted';
                return (
                  <tr key={sub.trackingId} className="hover:bg-[#FAF8F5]/70">
                    <td className="px-5 py-3.5 font-mono font-bold text-[#7B1123] whitespace-nowrap">
                      {sub.trackingId}
                    </td>
                    <td className="px-5 py-3.5 max-w-sm">
                      <div className="font-bold text-[#1C1917]">{sub.paperTitle}</div>
                      <div className="text-[11px] text-[#57534E]">{sub.trackTitle}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-[#1C1917]">{sub.authorName}</div>
                      <div className="text-[11px] text-[#57534E]">{sub.email}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => onCycleStatus(sub.trackingId, status)}
                        className={`rounded-full px-3 py-1 text-[10.5px] font-mono font-bold border cursor-pointer transition-all ${
                          status === 'Accepted'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : status === 'Under Review'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-[#7B1123]/10 text-[#7B1123] border-[#7B1123]/25'
                        }`}
                      >
                        {status}
                      </button>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          printSubmissionPass({
                            trackingId: sub.trackingId,
                            authorName: sub.authorName,
                            email: sub.email,
                            phone: sub.phone || 'Not Provided',
                            institution: sub.institution || 'NSIT / Academic Delegate',
                            trackTitle: sub.trackTitle,
                            paperTitle: sub.paperTitle,
                            fileName: sub.fileName || `${sub.trackingId}.pdf`,
                            fileSize: sub.fileSize || '2.1 MB',
                            submittedAt: sub.submittedAt,
                          })
                        }
                        className="rounded-lg border border-[#E7E0D6] bg-white hover:border-[#7B1123] px-2.5 py-1 text-[11px] font-bold text-[#7B1123] cursor-pointer"
                      >
                        Print Slip
                      </button>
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
