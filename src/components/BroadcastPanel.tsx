import { Fragment, useState, useMemo, useEffect, useCallback } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  Info,
  Loader2,
  Megaphone,
  Send,
  Users,
} from 'lucide-react';
import {
  BROADCAST_TEMPLATES,
  plainTextToEmailHtml,
  substituteBroadcastPlaceholders,
  type BroadcastTemplateId,
} from '../utils/emailTemplates';
import { RESEARCH_TRACKS } from '../utils/constants';
import { downloadCsv } from '../utils/csvExport';
import { fetchBroadcastHistory, sendBroadcastAnnouncement } from '../utils/apiClient';
import type { BroadcastLogEntry, StoredDelegate, StoredSubmission } from '../types';

interface BroadcastPanelProps {
  delegates: StoredDelegate[];
  submissions: StoredSubmission[];
  onToast: (message: string, type: 'success' | 'error' | 'info') => void;
  onBroadcastSent?: () => void;
}

const AUDIENCE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All Registered Delegates' },
  { value: 'verified', label: 'UTR Verified Delegates Only' },
  { value: 'pending', label: 'Pending UTR Delegates Only' },
  { value: 'faculty', label: 'Faculty / Academicians' },
  { value: 'ug-students', label: 'UG Students' },
  ...RESEARCH_TRACKS.map((t) => ({
    value: `track-${t.code}`,
    label: `${t.code}: ${t.title} Authors`,
  })),
];

interface EligibleRecipientPreview {
  email: string;
  fullName: string;
  delegateId: string;
  institution: string;
  category: string;
}

function resolveEligibleRecipients(
  audience: string,
  delegates: StoredDelegate[],
  submissions: StoredSubmission[]
): EligibleRecipientPreview[] {
  const validDelegates = delegates.filter((d) => d.email && d.email.includes('@'));
  if (audience.startsWith('track-')) {
    const code = audience.replace('track-', '').toUpperCase();
    const num = code.replace(/^T/, '');
    const seen = new Set<string>();
    const out: EligibleRecipientPreview[] = [];
    for (const s of submissions) {
      const tid = String(s.trackId || '').toUpperCase();
      const title = String(s.trackTitle || '').toUpperCase();
      if (tid === code || tid === `TRACK-${num}` || tid === num || title.includes(code)) {
        const em = String(s.email || '').trim().toLowerCase();
        if (!em.includes('@') || seen.has(em)) continue;
        seen.add(em);
        const del = validDelegates.find((d) => d.email.trim().toLowerCase() === em);
        out.push({
          email: em,
          fullName: s.authorName || del?.fullName || 'Author',
          delegateId: s.trackingId || del?.delegateId || 'ETIMS27',
          institution: s.institution || del?.institution || 'NSIT Bihta',
          category: del?.category || 'Author',
        });
      }
    }
    return out;
  }

  let filtered = validDelegates;
  if (audience === 'verified') filtered = validDelegates.filter((d) => d.utrVerified);
  else if (audience === 'pending') filtered = validDelegates.filter((d) => !d.utrVerified);
  else if (audience === 'faculty') {
    filtered = validDelegates.filter(
      (d) =>
        d.category.toLowerCase().includes('faculty') ||
        d.badge.toLowerCase().includes('faculty')
    );
  } else if (audience === 'ug-students') {
    filtered = validDelegates.filter(
      (d) => d.category === 'UG Students' || d.badge === 'Undergraduate'
    );
  }

  const seen = new Set<string>();
  const out: EligibleRecipientPreview[] = [];
  for (const d of filtered) {
    const em = d.email.trim().toLowerCase();
    if (!em || seen.has(em)) continue;
    seen.add(em);
    out.push({
      email: em,
      fullName: d.fullName || 'Delegate',
      delegateId: d.delegateId || 'ETIMS27',
      institution: d.institution || '',
      category: d.category || d.badge || 'Delegate',
    });
  }
  return out;
}

function sanitizePreviewHtml(raw: string): string {
  return raw
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<\/?(iframe|object|embed|form|input|button|meta|link|base)\b[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1=$2#$2');
}

export default function BroadcastPanel({
  delegates,
  submissions,
  onToast,
  onBroadcastSent,
}: BroadcastPanelProps) {
  const [templateId, setTemplateId] = useState<BroadcastTemplateId>('custom');
  const [editorMode, setEditorMode] = useState<'simple' | 'html'>('simple');
  const [targetAudience, setTargetAudience] = useState<string>('all');
  const [subject, setSubject] = useState<string>(BROADCAST_TEMPLATES.custom.subject);
  const [plainMessage, setPlainMessage] = useState<string>(BROADCAST_TEMPLATES.custom.plainText);
  const [htmlContent, setHtmlContent] = useState<string>(BROADCAST_TEMPLATES.custom.html);
  const [roomVars, setRoomVars] = useState({
    paperTitle: 'AI-Driven Smart Grid Optimization',
    newRoom: 'Seminar Hall B-204',
    timeSlot: '11:30 AM – 12:30 PM',
    date: '23 July 2027',
  });
  const [showPreview, setShowPreview] = useState(true);
  const [showRecipients, setShowRecipients] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);

  const [history, setHistory] = useState<BroadcastLogEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filterAudience, setFilterAudience] = useState<string>('all');
  const [filterSender, setFilterSender] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    const res = await fetchBroadcastHistory();
    setHistory(res.history);
    setLoadingHistory(false);
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleSelectTemplate = (id: BroadcastTemplateId) => {
    setTemplateId(id);
    if (id === 'paymentReminder') {
      setTargetAudience('pending');
    }
    const tpl = BROADCAST_TEMPLATES[id];
    setSubject(tpl.subject.slice(0, 100));
    setPlainMessage(tpl.plainText);
    setHtmlContent(tpl.html);
  };

  const handleModeSwitch = (mode: 'simple' | 'html') => {
    if (mode === editorMode) return;
    const preset = BROADCAST_TEMPLATES[templateId];
    if (mode === 'html') {
      if (plainMessage.trim() === preset.plainText.trim()) {
        setHtmlContent(preset.html);
      } else {
        setHtmlContent(plainTextToEmailHtml(plainMessage) || preset.html);
      }
    }
    setEditorMode(mode);
  };

  const insertPlaceholder = (token: string) => {
    if (editorMode === 'simple') {
      setPlainMessage((prev) => `${prev}${prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' '}${token}`);
    } else {
      setHtmlContent((prev) => `${prev}${prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' '}${token}`);
    }
  };

  const eligibleRecipients = useMemo(
    () => resolveEligibleRecipients(targetAudience, delegates, submissions),
    [targetAudience, delegates, submissions]
  );

  const sampleVars = useMemo(() => {
    const sampleDel = eligibleRecipients[0] || delegates[0];
    return {
      fullName: sampleDel?.fullName || 'Suryakant Sinha',
      delegateId: sampleDel?.delegateId || 'ETIMS27-FAC-3041',
      institution: sampleDel?.institution || 'NSIT Bihta, Patna',
      category: sampleDel?.category || 'Faculty / Academicians',
      ...roomVars,
    };
  }, [eligibleRecipients, delegates, roomVars]);

  const previewSubject = useMemo(
    () => substituteBroadcastPlaceholders(subject, sampleVars, false),
    [subject, sampleVars]
  );

  const effectiveHtmlBody = useMemo(
    () => (editorMode === 'simple' ? plainTextToEmailHtml(plainMessage) : htmlContent),
    [editorMode, plainMessage, htmlContent]
  );

  const previewHtml = useMemo(
    () => sanitizePreviewHtml(substituteBroadcastPlaceholders(effectiveHtmlBody, sampleVars, true)),
    [effectiveHtmlBody, sampleVars]
  );

  const eligibleCount = eligibleRecipients.length;

  const batchCount = Math.min(50, eligibleCount);
  const queuedCount = Math.max(0, eligibleCount - 50);
  const isValidForm =
    subject.trim().length > 0 &&
    subject.trim().length <= 100 &&
    effectiveHtmlBody.trim().length > 0 &&
    Boolean(targetAudience);

  const handleConfirmSend = async () => {
    setConfirmOpen(false);
    setSending(true);
    const res = await sendBroadcastAnnouncement({
      subject: subject.trim(),
      htmlContent: effectiveHtmlBody.trim(),
      targetAudience,
      templateId,
      variables: roomVars,
    });
    setSending(false);

    if (!res.ok) {
      onToast(res.message || 'Broadcast failed. Check email provider configuration.', 'error');
      return;
    }

    if (res.status === 'no_email_provider') {
      onToast('Broadcast logged, but no Brevo/Resend API key is configured.', 'info');
    } else if (res.totalEligible === 0) {
      onToast('No eligible recipients found for this target audience.', 'info');
    } else {
      onToast(
        `Sent to ${res.sentCount} of ${res.totalEligible} recipients${
          res.queuedCount > 0 ? ` (${res.queuedCount} queued)` : ''
        }.`,
        'success'
      );
    }

    await loadHistory();
    onBroadcastSent?.();
  };

  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      if (filterAudience !== 'all' && item.targetAudience !== filterAudience) return false;
      if (
        filterSender.trim() &&
        !item.senderEmail.toLowerCase().includes(filterSender.trim().toLowerCase()) &&
        !item.subject.toLowerCase().includes(filterSender.trim().toLowerCase())
      ) {
        return false;
      }
      if (dateFrom) {
        const ts = Date.parse(item.timestamp);
        const fromTs = Date.parse(`${dateFrom}T00:00:00`);
        if (!Number.isNaN(ts) && !Number.isNaN(fromTs) && ts < fromTs) return false;
      }
      if (dateTo) {
        const ts = Date.parse(item.timestamp);
        const toTs = Date.parse(`${dateTo}T23:59:59`);
        if (!Number.isNaN(ts) && !Number.isNaN(toTs) && ts > toTs) return false;
      }
      return true;
    });
  }, [history, filterAudience, filterSender, dateFrom, dateTo]);

  const handleExportHistoryCsv = () => {
    downloadCsv(
      'ETIMS2027_Broadcast_History.csv',
      ['Broadcast ID', 'Timestamp', 'Sender', 'Subject', 'Target Audience', 'Eligible', 'Sent', 'Queued', 'Status'],
      filteredHistory.map((h) => [
        h.id,
        h.timestamp,
        h.senderEmail,
        h.subject,
        h.targetAudience,
        h.recipientCount,
        h.sentCount,
        h.queuedCount,
        h.status,
      ])
    );
    onToast(`Exported ${filteredHistory.length} broadcast records to CSV`, 'info');
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7B1123] text-[#F3D993]">
              <Megaphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-heading text-lg font-extrabold text-[#1C1917]">
                Send Conference Announcement
              </h2>
              <p className="text-xs text-[#57534E] mt-0.5 flex items-center gap-1.5">
                <Info className="h-3.5 w-3.5 text-[#BF982E] shrink-0" />
                <span>
                  Rate limit: max <strong>50 emails per request</strong>. Larger audiences queue remaining recipients for the next batch.
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowRecipients((p) => !p)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#BF982E]/50 bg-[#FAF8F5] hover:border-[#7B1123] px-3.5 py-2 text-xs font-mono font-bold text-[#7B1123] shrink-0 cursor-pointer transition-colors"
            title="Click to inspect eligible recipients"
          >
            <Users className="h-4 w-4 text-[#BF982E]" />
            <span>
              Sending to {batchCount} of {eligibleCount} eligible
            </span>
            {showRecipients ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {showRecipients && (
          <div className="rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-3">
            <div className="text-[10px] font-mono font-bold uppercase text-[#57534E] mb-2">
              Eligible Recipients ({eligibleCount})
            </div>
            {eligibleRecipients.length === 0 ? (
              <p className="text-xs text-[#78716C]">No matching recipients for this audience.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                {eligibleRecipients.map((r, idx) => (
                  <span
                    key={r.email}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] ${
                      idx < 50
                        ? 'bg-white border-[#E7E0D6] text-[#1C1917]'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <strong className="font-semibold">{r.fullName}</strong>
                    <span className="font-mono text-[10px] text-[#7B1123]">{r.delegateId}</span>
                    <span className="text-[#57534E]">&lt;{r.email}&gt;</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Composer + Live Preview Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Form Column */}
        <div className="lg:col-span-7 rounded-2xl border border-[#E7E0D6] bg-white p-5 shadow-xs space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-mono font-bold uppercase text-[#57534E] mb-1">
                Template Preset
              </label>
              <select
                value={templateId}
                onChange={(e) => handleSelectTemplate(e.target.value as BroadcastTemplateId)}
                className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] px-3 py-2 text-xs font-semibold text-[#1C1917] focus:border-[#7B1123] focus:bg-white focus:outline-none"
              >
                {Object.values(BROADCAST_TEMPLATES).map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-mono font-bold uppercase text-[#57534E] mb-1">
                Recipient Target <span className="text-[#7B1123]">*</span>
              </label>
              <select
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] px-3 py-2 text-xs font-semibold text-[#1C1917] focus:border-[#7B1123] focus:bg-white focus:outline-none"
              >
                {AUDIENCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {templateId === 'roomChange' && (
            <div className="grid gap-2.5 sm:grid-cols-2 rounded-xl border border-[#BF982E]/35 bg-[#FAF8F5] p-3">
              <div>
                <label className="block text-[10px] font-mono font-bold text-[#78716C] mb-1">
                  New Room / Venue
                </label>
                <input
                  type="text"
                  value={roomVars.newRoom}
                  onChange={(e) => setRoomVars((p) => ({ ...p, newRoom: e.target.value }))}
                  className="w-full rounded-lg border border-[#E7E0D6] bg-white px-2.5 py-1.5 text-xs text-[#1C1917]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono font-bold text-[#78716C] mb-1">
                  Time Slot
                </label>
                <input
                  type="text"
                  value={roomVars.timeSlot}
                  onChange={(e) => setRoomVars((p) => ({ ...p, timeSlot: e.target.value }))}
                  className="w-full rounded-lg border border-[#E7E0D6] bg-white px-2.5 py-1.5 text-xs text-[#1C1917]"
                />
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] font-mono font-bold uppercase text-[#57534E]">
                Subject <span className="text-[#7B1123]">*</span>
              </label>
              <span
                className={`text-[10px] font-mono font-bold ${
                  subject.length > 100 ? 'text-red-600' : 'text-[#78716C]'
                }`}
              >
                {subject.length}/100
              </span>
            </div>
            <input
              type="text"
              maxLength={100}
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Enter announcement subject..."
              className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#1C1917] focus:border-[#7B1123] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <label className="block text-[11px] font-mono font-bold uppercase text-[#57534E]">
                  Message <span className="text-[#7B1123]">*</span>
                </label>
                <div className="inline-flex rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] p-0.5 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('simple')}
                    className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                      editorMode === 'simple'
                        ? 'bg-[#7B1123] text-white'
                        : 'text-[#57534E] hover:text-[#1C1917]'
                    }`}
                  >
                    Simple Text
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('html')}
                    className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                      editorMode === 'html'
                        ? 'bg-[#7B1123] text-white'
                        : 'text-[#57534E] hover:text-[#1C1917]'
                    }`}
                  >
                    HTML / CSS
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {[
                  { token: '{{fullName}}', label: '+ Name' },
                  { token: '{{delegateId}}', label: '+ Pass ID' },
                  { token: '{{institution}}', label: '+ Institution' },
                  { token: '{{category}}', label: '+ Category' },
                ].map((item) => (
                  <button
                    key={item.token}
                    type="button"
                    onClick={() => insertPlaceholder(item.token)}
                    title={`Insert ${item.token}`}
                    className="rounded-md border border-[#E7E0D6] bg-[#FAF8F5] hover:border-[#7B1123] px-2 py-0.5 text-[10px] font-bold text-[#7B1123] cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            {editorMode === 'simple' ? (
              <textarea
                rows={9}
                required
                value={plainMessage}
                onChange={(e) => setPlainMessage(e.target.value)}
                placeholder="Write your message in plain English (blank lines create new paragraphs)..."
                className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-3 text-xs text-[#1C1917] focus:border-[#7B1123] focus:bg-white focus:outline-none leading-relaxed"
              />
            ) : (
              <textarea
                rows={9}
                required
                value={htmlContent}
                onChange={(e) => setHtmlContent(e.target.value)}
                placeholder="Write custom HTML & inline CSS..."
                className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-3 font-mono text-xs text-[#1C1917] focus:border-[#7B1123] focus:bg-white focus:outline-none leading-relaxed"
              />
            )}
          </div>

          {queuedCount > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <AlertCircle className="h-4 w-4 text-amber-700 shrink-0" />
              <span>
                First <strong>50</strong> sent immediately, remaining <strong>{queuedCount}</strong> queued for next batch.
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E7E0D6]">
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white hover:border-[#7B1123] px-3.5 py-2 text-xs font-bold text-[#57534E] hover:text-[#7B1123] cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{showPreview ? 'Hide Preview' : 'Show Preview'}</span>
            </button>

            <button
              type="button"
              disabled={!isValidForm || sending}
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#7B1123] hover:bg-[#5C1324] disabled:opacity-50 px-5 py-2.5 text-xs font-bold text-white shadow-sm cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>{sending ? 'Dispatching...' : `Send Announcement (${batchCount})`}</span>
            </button>
          </div>
        </div>

        {/* Live Preview Column */}
        {showPreview && (
          <div className="lg:col-span-5 min-w-0 rounded-2xl border border-[#E7E0D6] bg-white overflow-hidden shadow-xs flex flex-col">
            <div className="bg-[#7B1123] px-4 py-3 border-b-2 border-[#BF982E] flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#F3D993] block">
                  Live Sample Preview
                </span>
                <span className="text-xs font-bold text-white truncate block">
                  [ETIMS 2027] {previewSubject}
                </span>
              </div>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-mono text-[#F3D993] shrink-0">
                {sampleVars.delegateId}
              </span>
            </div>
            <div className="p-4 bg-[#FAF8F5] flex-1 min-w-0">
              <div
                className="rounded-xl border border-[#E7E0D6] bg-white p-4 text-xs leading-relaxed shadow-2xs break-words overflow-x-auto"
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Broadcast History Section */}
      <div className="rounded-2xl border border-[#E7E0D6] bg-white shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E7E0D6] flex flex-wrap items-center justify-between gap-3 bg-[#FAF8F5]/60">
          <div>
            <h3 className="font-heading text-sm font-extrabold text-[#1C1917]">
              Broadcast History ({filteredHistory.length})
            </h3>
            <p className="text-[11px] text-[#57534E]">
              Click any row to inspect message content and recipient delivery status
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportHistoryCsv}
            disabled={filteredHistory.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white hover:border-[#7B1123] disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-[#7B1123] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export History CSV</span>
          </button>
        </div>

        {/* History Filters */}
        <div className="px-5 py-3 border-b border-[#E7E0D6] grid gap-2.5 sm:grid-cols-4 bg-white">
          <input
            type="text"
            value={filterSender}
            onChange={(e) => setFilterSender(e.target.value)}
            placeholder="Filter by sender or subject..."
            className="rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-3 py-1.5 text-xs text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
          />
          <select
            value={filterAudience}
            onChange={(e) => setFilterAudience(e.target.value)}
            className="rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-3 py-1.5 text-xs text-[#1C1917] focus:border-[#7B1123] focus:outline-none"
          >
            <option value="all">All Audiences</option>
            {AUDIENCE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Filter from date"
            className="rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-3 py-1.5 text-xs text-[#1C1917]"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Filter to date"
            className="rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-3 py-1.5 text-xs text-[#1C1917]"
          />
        </div>

        {loadingHistory ? (
          <div className="p-8 text-center text-xs text-[#78716C]">Loading broadcast history...</div>
        ) : filteredHistory.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#78716C]">No broadcasts recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F5] text-[10px] font-mono uppercase text-[#57534E] border-b border-[#E7E0D6]">
                <tr>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Sender</th>
                  <th className="px-4 py-2.5">Subject</th>
                  <th className="px-4 py-2.5">Target Audience</th>
                  <th className="px-4 py-2.5">Recipients</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E0D6]">
                {filteredHistory.map((item) => {
                  const isExpanded = expandedId === item.id;
                  return (
                    <Fragment key={item.id}>
                      <tr
                        onClick={() => setExpandedId(isExpanded ? null : item.id)}
                        className="hover:bg-[#FAF8F5]/70 cursor-pointer transition-colors"
                      >
                        <td className="px-4 py-3 font-mono text-[11px] text-[#57534E] whitespace-nowrap">
                          {new Date(item.timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                        </td>
                        <td className="px-4 py-3 font-medium text-[#1C1917]">{item.senderEmail}</td>
                        <td className="px-4 py-3 font-semibold text-[#7B1123] max-w-[220px] truncate">
                          {item.subject}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px]">{item.targetAudience}</td>
                        <td className="px-4 py-3 font-mono font-bold">
                          {item.sentCount}/{item.recipientCount}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono font-bold ${
                              item.status === 'sent'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            <span>{item.status}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4 inline text-[#57534E]" />
                          ) : (
                            <ChevronDown className="h-4 w-4 inline text-[#57534E]" />
                          )}
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr key={`${item.id}-detail`} className="bg-[#FAF8F5]">
                          <td colSpan={7} className="px-5 py-4 space-y-3">
                            {item.htmlContent && (
                              <div className="rounded-xl border border-[#E7E0D6] bg-white p-3.5 text-xs">
                                <div className="text-[10px] font-mono font-bold uppercase text-[#78716C] mb-1.5">
                                  Message Content
                                </div>
                                <div
                                  dangerouslySetInnerHTML={{
                                    __html: sanitizePreviewHtml(item.htmlContent),
                                  }}
                                />
                              </div>
                            )}
                            {Array.isArray(item.deliveryResults) && item.deliveryResults.length > 0 && (
                              <div>
                                <div className="text-[10px] font-mono font-bold uppercase text-[#78716C] mb-1.5">
                                  Per-Recipient Delivery ({item.deliveryResults.length})
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {item.deliveryResults.map((dr) => (
                                    <span
                                      key={dr.email}
                                      className={`rounded-md px-2 py-0.5 text-[10px] font-mono border ${
                                        dr.ok
                                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                          : 'bg-red-50 border-red-200 text-red-800'
                                      }`}
                                    >
                                      {dr.email} ({dr.ok ? 'sent' : 'failed'})
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#E7E0D6] bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7B1123]/10 text-[#7B1123]">
                <Megaphone className="h-5 w-5" />
              </div>
              <div>
                <h4 className="font-heading text-base font-extrabold text-[#1C1917]">
                  Confirm Conference Broadcast
                </h4>
                <p className="text-xs text-[#57534E] mt-1">
                  Send to <strong>{batchCount}</strong> recipients
                  {queuedCount > 0 ? ` (${queuedCount} additional queued)` : ''}? This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-3 text-xs space-y-1.5">
              <div>
                <strong className="text-[#78716C]">Subject:</strong> {subject}
              </div>
              <div>
                <strong className="text-[#78716C]">Audience:</strong> {targetAudience}
              </div>
              {eligibleRecipients.length > 0 && (
                <div className="pt-1 border-t border-[#E7E0D6]">
                  <strong className="text-[#78716C] block mb-1">Recipients:</strong>
                  <div className="max-h-28 overflow-y-auto space-y-0.5 text-[11px]">
                    {eligibleRecipients.slice(0, 8).map((r) => (
                      <div key={r.email} className="truncate">
                        <span className="font-semibold text-[#1C1917]">{r.fullName}</span>{' '}
                        <span className="font-mono text-[#7B1123]">({r.delegateId})</span> &bull;{' '}
                        <span className="text-[#57534E]">{r.email}</span>
                      </div>
                    ))}
                    {eligibleRecipients.length > 8 && (
                      <div className="font-mono text-[10px] text-[#78716C]">
                        +{eligibleRecipients.length - 8} more recipients
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="rounded-xl border border-[#E7E0D6] bg-white px-4 py-2 text-xs font-bold text-[#57534E] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSend}
                className="rounded-xl bg-[#7B1123] hover:bg-[#5C1324] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Confirm &amp; Send
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
