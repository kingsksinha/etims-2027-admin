import { useState, useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Loader2,
  Mail,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { retryAllFailedEmails, retryEmailLog } from '../utils/apiClient';
import type { EmailDeliveryLogEntry, EmailDeliveryStatus, EmailLogCounts } from '../types';

interface EmailDeliveryPanelProps {
  logs: EmailDeliveryLogEntry[];
  counts: EmailLogCounts;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onToast: (message: string, type: 'success' | 'error' | 'info') => void;
  onAuditChanged?: () => void;
}

type StatusFilter = 'all' | EmailDeliveryStatus;

export default function EmailDeliveryPanel({
  logs,
  counts,
  loading,
  onRefresh,
  onToast,
  onAuditChanged,
}: EmailDeliveryPanelProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [retryingAll, setRetryingAll] = useState(false);
  const [editTarget, setEditTarget] = useState<EmailDeliveryLogEntry | null>(null);
  const [editedEmail, setEditedEmail] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const filteredLogs = useMemo(() => {
    if (filter === 'all') return logs;
    return logs.filter((l) => l.status === filter);
  }, [logs, filter]);

  const handleRetry = async (entry: EmailDeliveryLogEntry) => {
    setRetryingId(entry.id);
    const res = await retryEmailLog(entry.id);
    setRetryingId(null);
    onToast(res.message, res.ok ? 'success' : 'error');
    await onRefresh();
    onAuditChanged?.();
  };

  const handleRetryAll = async () => {
    setRetryingAll(true);
    const res = await retryAllFailedEmails();
    setRetryingAll(false);
    if (!res.ok) {
      onToast('Bulk retry request failed.', 'error');
    } else if (res.attempted === 0) {
      onToast('No failed emails to retry.', 'info');
    } else {
      onToast(
        `Retried ${res.attempted} failed emails: ${res.succeeded} sent, ${res.stillFailed} still failed.`,
        res.stillFailed === 0 ? 'success' : 'info'
      );
    }
    await onRefresh();
    onAuditChanged?.();
  };

  const handleEditAndRetry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const clean = editedEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      onToast('Please enter a valid email address.', 'error');
      return;
    }
    setSavingEdit(true);
    const res = await retryEmailLog(editTarget.id, clean);
    setSavingEdit(false);
    onToast(res.message, res.ok ? 'success' : 'error');
    setEditTarget(null);
    await onRefresh();
    onAuditChanged?.();
  };

  const pills: Array<{ id: StatusFilter; label: string; count: number; tone: string }> = [
    { id: 'all', label: 'All', count: counts.total, tone: 'text-[#1C1917]' },
    { id: 'failed', label: 'Failed', count: counts.failed, tone: 'text-red-700' },
    { id: 'bounced', label: 'Bounced', count: counts.bounced, tone: 'text-amber-800' },
    { id: 'sent', label: 'Sent', count: counts.sent, tone: 'text-emerald-700' },
  ];

  return (
    <div className="rounded-2xl border border-[#E7E0D6] bg-white shadow-xs overflow-hidden">
      {/* Header & Filter Pills */}
      <div className="px-5 py-4 border-b border-[#E7E0D6] bg-[#FAF8F5]/70 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {pills.map((p) => {
            const active = filter === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setFilter(p.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#7B1123] text-white border-[#7B1123]'
                    : `bg-white ${p.tone} border-[#E7E0D6] hover:border-[#7B1123]/40`
                }`}
              >
                <span>{p.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                    active ? 'bg-white/20 text-white' : 'bg-[#FAF8F5] text-[#57534E]'
                  }`}
                >
                  {p.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void onRefresh();
            }}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white hover:border-[#7B1123] px-3 py-1.5 text-xs font-bold text-[#57534E] hover:text-[#7B1123] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleRetryAll}
            disabled={retryingAll || counts.failed === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#7B1123] hover:bg-[#5C1324] disabled:opacity-50 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            {retryingAll ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
            <span>Retry All Failed ({counts.failed})</span>
          </button>
        </div>
      </div>

      {/* Delivery Table */}
      {loading && logs.length === 0 ? (
        <div className="p-8 text-center text-xs text-[#78716C]">Loading email delivery logs...</div>
      ) : filteredLogs.length === 0 ? (
        <div className="p-8 text-center text-xs text-[#78716C] flex flex-col items-center gap-2">
          <Mail className="h-5 w-5 text-[#BF982E]" />
          <span>No email delivery logs found for this filter.</span>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF8F5] text-[10px] font-mono uppercase text-[#57534E] border-b border-[#E7E0D6]">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Recipient &amp; Pass ID</th>
                <th className="px-4 py-3">Template</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Error / Attempts</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E0D6]">
              {filteredLogs.map((entry) => {
                const isRetryable = entry.status === 'failed' || entry.status === 'bounced';
                const isBusy = retryingId === entry.id;
                return (
                  <tr key={entry.id} className="hover:bg-[#FAF8F5]/60 transition-colors">
                    <td className="px-4 py-3 font-mono text-[11px] text-[#57534E] whitespace-nowrap">
                      {new Date(entry.timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#1C1917]">{entry.to || '—'}</div>
                      <div className="flex items-center gap-2 mt-0.5">
                        {entry.passId && (
                          <span className="font-mono text-[10.5px] font-bold text-[#7B1123]">
                            {entry.passId}
                          </span>
                        )}
                        <span className="text-[11px] text-[#78716C] truncate max-w-[200px]">
                          {entry.subject}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[10.5px] text-[#57534E]">
                      {entry.template}
                    </td>
                    <td className="px-4 py-3">
                      {entry.status === 'sent' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10.5px] font-mono font-bold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Sent</span>
                        </span>
                      )}
                      {entry.status === 'failed' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[10.5px] font-mono font-bold text-red-700">
                          <XCircle className="h-3 w-3" />
                          <span>Failed</span>
                        </span>
                      )}
                      {entry.status === 'bounced' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10.5px] font-mono font-bold text-amber-800">
                          <AlertTriangle className="h-3 w-3" />
                          <span>Bounced</span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 max-w-[240px]">
                      <div className="text-[11px] font-mono text-[#57534E]">
                        Attempts: <strong>{entry.attempts}</strong>
                        {entry.providerId ? ` • ID: ${entry.providerId.slice(0, 14)}` : ''}
                      </div>
                      {entry.error && (
                        <div className="text-[11px] text-red-700 truncate" title={entry.error}>
                          {entry.error}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {isRetryable ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy || retryingAll}
                            onClick={() => handleRetry(entry)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#7B1123]/30 bg-white hover:bg-[#7B1123] hover:text-white px-2.5 py-1 text-[11px] font-bold text-[#7B1123] cursor-pointer disabled:opacity-50 transition-colors"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <RotateCcw className="h-3 w-3" />
                            )}
                            <span>Retry</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || retryingAll}
                            onClick={() => {
                              setEditTarget(entry);
                              setEditedEmail(entry.to);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E7E0D6] bg-white hover:border-[#7B1123] px-2.5 py-1 text-[11px] font-bold text-[#57534E] hover:text-[#7B1123] cursor-pointer disabled:opacity-50 transition-colors"
                          >
                            <Edit3 className="h-3 w-3" />
                            <span>Edit &amp; Retry</span>
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] font-mono text-[#A8A29E]">Delivered</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit & Retry Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleEditAndRetry}
            className="w-full max-w-md rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xl space-y-4"
          >
            <div>
              <h4 className="font-heading text-base font-extrabold text-[#1C1917]">
                Edit Recipient &amp; Retry Email
              </h4>
              <p className="text-xs text-[#57534E] mt-1">
                Fix any typo in the email address below. If linked to Pass ID{' '}
                <strong className="font-mono text-[#7B1123]">{editTarget.passId || '—'}</strong>, the
                delegate record will also be updated.
              </p>
            </div>
            <div>
              <label className="block text-[11px] font-mono font-bold uppercase text-[#57534E] mb-1">
                Recipient Email Address
              </label>
              <input
                type="email"
                required
                value={editedEmail}
                onChange={(e) => setEditedEmail(e.target.value)}
                className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#1C1917] focus:border-[#7B1123] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-xl border border-[#E7E0D6] bg-white px-4 py-2 text-xs font-bold text-[#57534E] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7B1123] hover:bg-[#5C1324] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                <span>Update &amp; Retry</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
