import { useState, useMemo, useEffect, useRef } from 'react';
import { FileSpreadsheet, Search, Trash2, Upload, X } from 'lucide-react';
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
  onImportSimilarity?: (
    entries: Array<{ trackingId: string; similarityScore: number }>,
    autoAdvance: boolean
  ) => Promise<void>;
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
  onImportSimilarity,
}: ManuscriptsTableProps) {
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<ManuscriptFilter>(getInitialManuscriptFilter);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [importing, setImporting] = useState(false);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const { parsedEntries, unmatchedIds } = useMemo(() => {
    const knownIds = new Set(submissions.map((s) => s.trackingId.toUpperCase()));
    const results: Array<{ trackingId: string; similarityScore: number }> = [];
    const unmatched: string[] = [];
    const seen = new Set<string>();

    for (const rawLine of importText.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      const idMatch = line.toUpperCase().match(/ETIMS27-[A-Z0-9-]+/);
      if (!idMatch) continue;
      const trackingId = idMatch[0];

      if (!knownIds.has(trackingId)) {
        if (!unmatched.includes(trackingId)) unmatched.push(trackingId);
        continue;
      }
      if (seen.has(trackingId)) continue;

      const cells = line
        .split(/[,\t]/)
        .map((c) => c.replace(/^["']|["']$/g, '').trim());
      const idCellIdx = cells.findIndex((c) => c.toUpperCase().includes(trackingId));

      let score: number | null = null;
      // 1. Prefer any cell with an explicit % sign (e.g. "8.5%")
      for (const cell of cells) {
        const pct = cell.match(/^(\d+(?:\.\d+)?)\s*%$/);
        if (pct) {
          const val = Number(pct[1]);
          if (Number.isFinite(val) && val >= 0 && val <= 100) {
            score = val;
            break;
          }
        }
      }
      // 2. Otherwise check cells after the Tracking ID for a standalone 0-100 number
      if (score === null && idCellIdx >= 0) {
        for (let i = idCellIdx + 1; i < cells.length; i += 1) {
          const numMatch = cells[i].match(/^(\d+(?:\.\d+)?)$/);
          if (numMatch) {
            const val = Number(numMatch[1]);
            if (Number.isFinite(val) && val >= 0 && val <= 100) {
              score = val;
              break;
            }
          }
        }
      }
      // 3. Final fallback: first explicit "<num>%" anywhere on the line
      if (score === null) {
        const anyPct = line.match(/(\d+(?:\.\d+)?)\s*%/);
        if (anyPct) {
          const val = Number(anyPct[1]);
          if (Number.isFinite(val) && val >= 0 && val <= 100) score = val;
        }
      }

      if (score === null) continue;
      seen.add(trackingId);
      results.push({ trackingId, similarityScore: Math.round(score * 10) / 10 });
    }
    return { parsedEntries: results, unmatchedIds: unmatched };
  }, [importText, submissions]);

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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-sm">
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
          {onImportSimilarity && (
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#BF982E]/60 bg-[#FAF8F5] hover:bg-[#7B1123] hover:text-white hover:border-[#7B1123] px-3 py-2 text-xs font-bold text-[#7B1123] transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Import Similarity %</span>
            </button>
          )}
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
        <table className="desk-records w-full text-left text-xs border-collapse">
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
              <th className="px-4 py-3">Review stage (click to cycle &amp; email)</th>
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
                      <div className="flex flex-wrap items-center gap-1.5">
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
                        {typeof sub.similarityScore === 'number' && (
                          <span
                            title={
                              sub.plagiarismCheckedAt
                                ? `Checked: ${sub.plagiarismCheckedAt}`
                                : 'Recorded similarity index'
                            }
                            className={`rounded-full px-2 py-0.5 text-[10px] font-mono font-bold border ${
                              sub.similarityScore <= 15
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-red-50 text-red-700 border-red-200'
                            }`}
                          >
                            {sub.similarityScore}% {sub.similarityScore <= 15 ? 'Pass' : 'High'}
                          </span>
                        )}
                      </div>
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

      {importOpen && onImportSimilarity && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Import plagiarism similarity scores"
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-heading text-base font-bold text-[#1C1917]">
                  Import Plagiarism Similarity Scores
                </h3>
                <p className="text-xs text-[#57534E] mt-0.5">
                  Upload a Turnitin / DrillBit CSV export or paste lines containing Tracking IDs and similarity %.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-lg p-1 text-[#78716C] hover:bg-[#FAF8F5] cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv,.txt"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const text = await file.text();
                    setImportText(text);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => csvInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] hover:border-[#7B1123] px-3 py-1.5 text-xs font-bold text-[#1C1917] cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5 text-[#7B1123]" />
                  <span>Load CSV / Text File</span>
                </button>
                {submissions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const lines = submissions.slice(0, 10).map((s, idx) => {
                        const samplePct = idx % 3 === 2 ? '24.5%' : `${8 + idx * 2}.5%`;
                        return `${s.trackingId}.pdf,${typeof s.similarityScore === 'number' ? `${s.similarityScore}%` : samplePct}`;
                      });
                      setImportText(`Document Name,Similarity %\n${lines.join('\n')}`);
                    }}
                    className="rounded-xl border border-[#BF982E]/50 bg-white hover:bg-[#FAF8F5] px-2.5 py-1.5 text-[11px] font-bold text-[#7B1123] cursor-pointer"
                  >
                    Fill My Current IDs
                  </button>
                )}
              </div>
              <span className="text-[11px] font-mono text-[#57534E]">
                Matched: <strong className="text-[#7B1123]">{parsedEntries.length}</strong>
                {parsedEntries.length > 0 && (
                  <>
                    {' '}
                    ({parsedEntries.filter((e) => e.similarityScore <= 15).length} Pass /{' '}
                    {parsedEntries.filter((e) => e.similarityScore > 15).length} High)
                  </>
                )}
              </span>
            </div>

            <textarea
              rows={6}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={'Example:\nETIMS27-TRK1-4012.pdf, 8.5%\nETIMS27-TRK2-1099.pdf, 24%'}
              className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-3 font-mono text-xs text-[#1C1917] focus:border-[#7B1123] focus:bg-white focus:outline-none"
            />

            {unmatchedIds.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                <strong>Not in your Manuscripts table:</strong>{' '}
                <span className="font-mono">{unmatchedIds.slice(0, 5).join(', ')}</span>
                {unmatchedIds.length > 5 ? ` (+${unmatchedIds.length - 5} more)` : ''}. Click{' '}
                <strong>Fill My Current IDs</strong> above to test with your real Tracking IDs.
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-[#1C1917] cursor-pointer">
              <input
                type="checkbox"
                checked={autoAdvance}
                onChange={(e) => setAutoAdvance(e.target.checked)}
                className="h-4 w-4 rounded border-[#D6CFC7] accent-[#7B1123]"
              />
              <span>Automatically move Passed papers (&le; 15%) to Under Review</span>
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={importing}
                onClick={() => setImportOpen(false)}
                className="rounded-xl border border-[#E7E0D6] bg-white px-4 py-2 text-xs font-bold text-[#57534E] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importing || parsedEntries.length === 0}
                onClick={async () => {
                  setImporting(true);
                  try {
                    await onImportSimilarity(parsedEntries, autoAdvance);
                    setImportOpen(false);
                    setImportText('');
                  } finally {
                    setImporting(false);
                  }
                }}
                className="rounded-xl bg-[#7B1123] hover:bg-[#5C1324] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {importing ? 'Applying...' : `Apply ${parsedEntries.length} Score(s)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
