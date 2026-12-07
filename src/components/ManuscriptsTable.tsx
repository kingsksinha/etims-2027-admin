import { useState, useMemo, useEffect } from 'react';
import { Search, Trash2 } from 'lucide-react';
import { printSubmissionPass } from '../utils/printPass';
import TableCheckbox from './TableCheckbox';
import type { ReviewStatus, StoredSubmission } from '../types';

type ManuscriptFilter = 'All' | 'Submitted' | 'Plagiarism Check' | 'Under Review' | 'Accepted';

const MANUSCRIPT_FILTERS: { label: ManuscriptFilter; param: string }[] = [
  { label: 'All', param: 'all' },
  { label: 'Submitted', param: 'submitted' },
  { label: 'Plagiarism Check', param: 'plagiarism-check' },
  { label: 'Under Review', param: 'under-review' },
  { label: 'Accepted', param: 'accepted' },
];

function getInitialManuscriptFilter(): ManuscriptFilter {
  if (typeof window === 'undefined') return 'All';
  const param = new URLSearchParams(window.location.search).get('filter')?.toLowerCase();
  return MANUSCRIPT_FILTERS.find((f) => f.param === param)?.label || 'All';
}

interface ManuscriptsTableProps {
  submissions: StoredSubmission[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: (visibleIds: string[]) => void;
  onClearSelection: () => void;
  onCycleStatus: (trackingId: string, current: ReviewStatus) => void;
  onSelectRow: (sub: StoredSubmission) => void;
  onDeleteRow: (sub: StoredSubmission) => void;
}

export default function ManuscriptsTable({
  submissions,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onClearSelection,
  onCycleStatus,
  onSelectRow,
  onDeleteRow,
}: ManuscriptsTableProps) {
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<ManuscriptFilter>(getInitialManuscriptFilter);

  useEffect(() => {
    const url = new URL(window.location.href);
    const param = MANUSCRIPT_FILTERS.find((f) => f.label === activeFilter)?.param;
    if (!param || activeFilter === 'All') {
      url.searchParams.delete('filter');
    } else {
      url.searchParams.set('filter', param);
    }
    window.history.replaceState({}, '', url.toString());
  }, [activeFilter]);

  const counts = useMemo(() => {
    let submitted = 0;
    let plagiarismCheck = 0;
    let underReview = 0;
    let accepted = 0;
    for (const s of submissions) {
      const st: ReviewStatus = s.reviewStatus || 'Submitted';
      if (st === 'Accepted') accepted += 1;
      else if (st === 'Under Review') underReview += 1;
      else if (st === 'Plagiarism Check') plagiarismCheck += 1;
      else submitted += 1;
    }
    return {
      All: submissions.length,
      Submitted: submitted,
      'Plagiarism Check': plagiarismCheck,
      'Under Review': underReview,
      Accepted: accepted,
    };
  }, [submissions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return submissions.filter((s) => {
      const status: ReviewStatus = s.reviewStatus || 'Submitted';
      if (activeFilter !== 'All' && status !== activeFilter) return false;
      if (!q) return true;
      return (
        s.trackingId.toLowerCase().includes(q) ||
        s.paperTitle.toLowerCase().includes(q) ||
        s.authorName.toLowerCase().includes(q) ||
        s.trackTitle.toLowerCase().includes(q)
      );
    });
  }, [submissions, query, activeFilter]);

  const visibleIds = useMemo(() => filtered.map((s) => s.trackingId), [filtered]);
  const selectedVisibleCount = visibleIds.filter((id) => selectedIds.has(id)).length;
  const allVisibleSelected = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;
  const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected;

  const handleFilterChange = (next: ManuscriptFilter) => {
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
            placeholder="Search Tracking ID, title, author, or track..."
            aria-label="Search manuscripts"
            className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] pl-8 pr-3 py-2 text-xs text-[#1C1917] focus:border-[#7B1123] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter manuscripts by review status">
          {MANUSCRIPT_FILTERS.map(({ label }) => {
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
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-[#FAF8F5] text-[#57534E] font-mono uppercase text-[10px] border-y border-[#E7E0D6]">
            <tr>
              <th className="pl-5 pr-2 py-3 w-10">
                <TableCheckbox
                  checked={allVisibleSelected}
                  indeterminate={someVisibleSelected}
                  onChange={() => onToggleSelectAll(visibleIds)}
                  ariaLabel="Select all visible manuscripts"
                />
              </th>
              <th className="px-4 py-3">Tracking ID</th>
              <th className="px-4 py-3">Paper Title &amp; Track</th>
              <th className="px-4 py-3">Corresponding Author</th>
              <th className="px-4 py-3">Review Stage (Click to Cycle)</th>
              <th className="px-5 py-3 text-right">Pass</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E0D6]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-xs text-[#57534E]">
                  No manuscripts match your search.
                </td>
              </tr>
            ) : (
              filtered.map((sub) => {
                const status: ReviewStatus = sub.reviewStatus || 'Submitted';
                const isSelected = selectedIds.has(sub.trackingId);
                return (
                  <tr
                    key={sub.trackingId}
                    onClick={() => onSelectRow(sub)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#7B1123]/[0.04]' : 'hover:bg-[#FAF8F5]/80'
                    }`}
                  >
                    <td className="pl-5 pr-2 py-3.5" onClick={(e) => e.stopPropagation()}>
                      <TableCheckbox
                        checked={isSelected}
                        onChange={() => onToggleSelect(sub.trackingId)}
                        ariaLabel={`Select manuscript ${sub.trackingId}`}
                      />
                    </td>
                    <td className="px-4 py-3.5 font-mono font-bold text-[#7B1123] whitespace-nowrap">
                      {sub.trackingId}
                    </td>
                    <td className="px-4 py-3.5 max-w-sm">
                      <div className="font-bold text-[#1C1917]">{sub.paperTitle}</div>
                      <div className="text-[11px] text-[#57534E]">{sub.trackTitle}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[#1C1917]">{sub.authorName}</div>
                      <div className="text-[11px] text-[#57534E]">{sub.email}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCycleStatus(sub.trackingId, status);
                        }}
                        className={`rounded-full px-3 py-1 text-[10.5px] font-mono font-bold border cursor-pointer transition-all ${
                          status === 'Accepted'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : status === 'Under Review'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : status === 'Plagiarism Check'
                            ? 'bg-sky-50 text-sky-700 border-sky-200'
                            : 'bg-[#7B1123]/10 text-[#7B1123] border-[#7B1123]/25'
                        }`}
                      >
                        {status}
                      </button>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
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
                            });
                          }}
                          className="rounded-lg border border-[#E7E0D6] bg-white hover:border-[#7B1123] px-2.5 py-1 text-[11px] font-bold text-[#7B1123] cursor-pointer"
                        >
                          Print Slip
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteRow(sub);
                          }}
                          aria-label={`Delete manuscript ${sub.trackingId}`}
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
