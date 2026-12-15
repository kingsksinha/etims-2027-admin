import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Mail,
  Printer,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { sendDelegatePassEmail } from '../utils/apiClient';
import { printDelegatePass, printSubmissionPass } from '../utils/printPass';
import type { ReviewStatus, StoredDelegate, StoredSubmission } from '../types';

interface DetailDrawerProps {
  onCertificate?: (updated:StoredDelegate)=>void;
  hasSubmittedPaper?: boolean;
  record: StoredSubmission | StoredDelegate | null;
  type: 'submission' | 'delegate' | null;
  onClose: () => void;
  onSetStatus: (trackingId: string, next: ReviewStatus) => void;
  onSaveSimilarity?: (trackingId: string, score: number, autoAdvance: boolean) => Promise<void>;
  onToggleUtr: (del: StoredDelegate, current: boolean) => void;
  onDelete: (type: 'submission' | 'delegate', id: string, label: string) => void;
}

const REVIEW_STAGES: { status: ReviewStatus; stageLabel: string }[] = [
  { status: 'Submitted', stageLabel: 'Submitted' },
  { status: 'Plagiarism Check', stageLabel: 'Plagiarism Check' },
  { status: 'Under Review', stageLabel: 'Under Review' },
  { status: 'Accepted', stageLabel: 'Accepted' },
];

export default function DetailDrawer({
  record,
  type,
  onClose,
  onSetStatus,
  onSaveSimilarity,
  onToggleUtr,
  onDelete,
  onCertificate,
  hasSubmittedPaper = false,
}: DetailDrawerProps) {
  const { addToast } = useToast();
  const [savingCertificate,setSavingCertificate]=useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [simInput, setSimInput] = useState('');
  const [savingSim, setSavingSim] = useState(false);

  const subRecord = type === 'submission' ? (record as StoredSubmission | null) : null;
  const subRecordId = subRecord?.trackingId ?? null;
  const subRecordScore = subRecord?.similarityScore;

  useEffect(() => {
    setSimInput(typeof subRecordScore === 'number' ? String(subRecordScore) : '');
  }, [subRecordId, subRecordScore]);

  useEffect(() => {
    if (!record) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [record, onClose]);

  if (!record || !type) return null;

  const isSubmission = type === 'submission';
  const sub = isSubmission ? (record as StoredSubmission) : null;
  const del = !isSubmission ? (record as StoredDelegate) : null;
  const recordId = sub ? sub.trackingId : del!.delegateId;

  const subStatus: ReviewStatus = sub?.reviewStatus || 'Submitted';
  const delVerified = Boolean(del?.utrVerified);

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Record details">
      <div
        className="fixed inset-0 bg-black/30 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 h-full w-full sm:w-[480px] bg-white shadow-2xl flex flex-col animate-slide-in-right">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E7E0D6] bg-[#FAF8F5] px-6 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-xs font-bold text-[#7B1123] truncate">{recordId}</span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#7B1123]/25 bg-[#7B1123]/10 px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase text-[#7B1123]">
              {isSubmission ? <FileText className="h-3 w-3" /> : <UserCheck className="h-3 w-3" />}
              <span>{isSubmission ? 'Manuscript' : 'Delegate'}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail drawer"
            className="rounded-lg p-1.5 text-[#57534E] hover:bg-[#E7E0D6]/50 hover:text-[#1C1917] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {sub && (
            <>
              <div className="space-y-2">
                <span
                  className={`inline-flex rounded-full px-3 py-1 text-[11px] font-mono font-bold border ${
                    subStatus === 'Accepted'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : subStatus === 'Under Review'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-[#7B1123]/10 text-[#7B1123] border-[#7B1123]/25'
                  }`}
                >
                  {subStatus}
                </span>
                <h3 className="font-heading text-lg font-black text-[#1C1917] leading-snug">
                  {sub.paperTitle}
                </h3>
                <p className="text-xs font-semibold text-[#7B1123]">{sub.trackTitle}</p>
              </div>

              <div className="rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-4 space-y-2">
                <div className="text-[10px] font-mono font-bold uppercase text-[#57534E]">
                  Corresponding Author
                </div>
                <div className="font-bold text-sm text-[#1C1917]">{sub.authorName}</div>
                {!!sub.coAuthors?.length && <p className="text-sm">Co-authors · {sub.coAuthors.join(', ')}</p>}
                <div className="text-[#57534E]">{sub.institution || 'Not Provided'}</div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
                  <a
                    href={`mailto:${encodeURIComponent(sub.email)}`}
                    className="text-[#7B1123] font-semibold hover:underline"
                  >
                    {sub.email}
                  </a>
                  {sub.phone && <span className="text-[#57534E] font-mono">{sub.phone}</span>}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] font-mono font-bold uppercase text-[#57534E]">Abstract</div>
                <div className="rounded-xl border border-[#E7E0D6] bg-white p-4 max-h-48 overflow-y-auto text-xs leading-relaxed text-[#1C1917] whitespace-pre-wrap">
                  {sub.abstract?.trim() || 'No abstract text stored for this submission.'}
                </div>
              </div>

              <div className="rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-4 grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[10px] font-mono uppercase text-[#57534E]">File Name</div>
                  <div className="font-semibold text-[#1C1917] truncate" title={sub.fileName}>
                    {sub.fileName || `${sub.trackingId}.pdf`}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase text-[#57534E]">File Size</div>
                  <div className="font-mono font-semibold text-[#1C1917]">{sub.fileSize || 'N/A'}</div>
                </div>
                <div className="col-span-2">
                  <div className="text-[10px] font-mono uppercase text-[#57534E]">Submitted At</div>
                  <div className="font-mono text-[#1C1917]">{sub.submittedAt}</div>
                </div>
                <div className="col-span-2 pt-2 border-t border-[#E7E0D6] flex flex-wrap items-center gap-2">
                  {sub.hasFile ? (
                    <>
                      <a
                        href={`/api/file?trackingId=${encodeURIComponent(sub.trackingId)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#7B1123] hover:bg-[#5C1324] px-3 py-1.5 text-[11px] font-bold text-white"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>View Uploaded File</span>
                      </a>
                      <a
                        href={`/api/file?trackingId=${encodeURIComponent(sub.trackingId)}&download=1`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E0D6] bg-white hover:border-[#7B1123] px-3 py-1.5 text-[11px] font-bold text-[#7B1123]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download</span>
                      </a>
                    </>
                  ) : (
                    <span className="text-[11px] text-[#78716C] italic">
                      Metadata only — no uploaded file stored for this entry.
                    </span>
                  )}
                </div>
              </div>
            </>
          )}

          {del && (
            <>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex rounded-full bg-[#BF982E]/15 border border-[#BF982E]/40 px-3 py-1 text-[11px] font-mono font-bold text-[#7B1123]">
                    {del.badge}
                  </span>
                  <span className="font-heading text-lg font-black text-emerald-700">{del.feeAmount}</span>
                </div>
                <h3 className="font-heading text-xl font-black text-[#1C1917]">{del.fullName}</h3>
                <p className="text-xs text-[#57534E]">{del.category}</p>
              </div>
              {onCertificate && <section className="rounded-xl border border-[#dbc79a] bg-[#fffaf1] p-4 text-sm">
                <h3 className="font-bold text-[#641427]">Participation certificate</h3>
                <p className="my-2 break-all text-xs">
                  {del.certificate?.id ||
                    (!hasSubmittedPaper
                      ? 'Manuscript submission is required to issue a certificate.'
                      : 'Requires verified payment.')}
                </p>
                {del.certificate && <p className="mb-3">{del.certificate.revokedAt?'Revoked':!del.utrVerified?'Inactive until payment is verified':'Issued · available in My ETIMS'}</p>}
                <button type="button" className="rounded-lg bg-[#641427] px-4 py-2 font-semibold text-white disabled:opacity-40"
                  disabled={savingCertificate||(!(del.certificate&&!del.certificate.revokedAt)&&(!del.utrVerified||!hasSubmittedPaper))}
                  onClick={async()=>{
                    const revoke=!!del.certificate&&!del.certificate.revokedAt;
                    if(!window.confirm((revoke?'Revoke':'Issue')+' the participation certificate for '+del.fullName+' ('+del.delegateId+')?'))return;
                    setSavingCertificate(true);
                    try{
                      const res=await fetch('/api/delegates',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({
                        action:revoke?'revoke_certificate':'issue_certificate',delegateId:del.delegateId,expectedId:del.certificate?.id||'',registeredAt:del.registeredAt
                      })});
                      const data=await res.json();
                      if(!res.ok||!data.delegate)throw new Error(data.message||'Sync and retry.');
                      onCertificate(data.delegate);
                      addToast(revoke?'Certificate revoked':data.emailSent?'Certificate issued and email accepted':'Certificate issued. Email failed. Use Resend email.',revoke||data.emailSent?'success':'error');
                    }catch(e){addToast(e instanceof Error?e.message:'Sync and retry.','error')}
                    finally{setSavingCertificate(false)}
                  }}>{savingCertificate?'Saving…':del.certificate&&!del.certificate.revokedAt?'Revoke certificate':'Issue certificate'}</button>
                {del.certificate&&!del.certificate.revokedAt&&del.utrVerified&&<button type="button" disabled={savingCertificate}
                  className="ml-3 py-2 font-semibold text-[#641427] underline" onClick={async()=>{
                    setSavingCertificate(true);
                    try{
                      const res=await fetch('/api/delegates',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},
                        body:JSON.stringify({action:'email_certificate',delegateId:del.delegateId,expectedId:del.certificate?.id})});
                      if(!res.ok||!(await res.json()).success) throw Error();
                      addToast('Certificate email accepted by provider','success');
                    }catch{addToast('Email could not be confirmed. Check email logs.','error')}
                    finally{setSavingCertificate(false)}
                  }}>Resend email</button>}
              </section>}

              <div className="rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-bold uppercase text-[#57534E]">
                    Contact &amp; Affiliation
                  </span>
                  {del.emailVerified ? (
                    <span
                      title={del.emailVerifiedAt ? `Verified at ${del.emailVerifiedAt}` : 'Email OTP verified'}
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-mono font-bold text-emerald-700"
                    >
                      <ShieldCheck className="h-3 w-3" />
                      <span>Email Verified</span>
                    </span>
                  ) : (
                    <span
                      title="Pre-OTP record"
                      className="inline-flex items-center rounded-full bg-zinc-100 border border-zinc-200 px-2 py-0.5 text-[10px] font-mono font-bold text-zinc-500"
                    >
                      Pre-OTP record
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {(del.photoDataUrl || del.hasPhoto) && (
                    <img
                      src={del.photoDataUrl || `/api/file?delegatePhotoId=${encodeURIComponent(del.delegateId)}`}
                      alt={del.fullName}
                      className="h-12 w-12 rounded-xl object-cover border border-[#BF982E] bg-[#FAF8F5] shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold text-[#1C1917]">{del.institution}</div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      <a
                        href={`mailto:${encodeURIComponent(del.email)}`}
                        className="text-[#7B1123] font-semibold hover:underline"
                      >
                        {del.email}
                      </a>
                      {del.phone && <span className="text-[#57534E] font-mono">{del.phone}</span>}
                    </div>
                  </div>
                </div>
                {del.emailVerifiedAt && (
                  <div className="text-[10px] font-mono text-emerald-700 pt-0.5">
                    Email verified at: {del.emailVerifiedAt}
                  </div>
                )}
                {(del.photoUnsupported || /^data:image\/webp/i.test(del.photoDataUrl || '')) && (
                  <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-mono font-bold text-amber-800">
                    Photo needs re-upload (unsupported format)
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#E7E0D6] bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold uppercase text-[#57534E]">
                    Payment &amp; UTR Verification
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-mono font-bold border ${
                      delVerified
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {delVerified ? (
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
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <div className="text-[10px] font-mono uppercase text-[#57534E]">Payment Mode</div>
                    <div className="font-semibold text-[#1C1917]">{del.paymentMode}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-mono uppercase text-[#57534E]">UTR / Ref</div>
                    <div className="font-mono font-bold text-[#1C1917]">{del.utrNumber || 'N/A'}</div>
                  </div>
                  {del.payerName && (
                    <div className="col-span-2">
                      <div className="text-[10px] font-mono uppercase text-[#57534E]">Payer Name / UPI ID</div>
                      <div className="font-semibold text-[#1C1917]">{del.payerName}</div>
                    </div>
                  )}
                  {del.utrVerifiedAt && (
                    <div className="col-span-2">
                      <div className="text-[10px] font-mono uppercase text-[#57534E]">Verified At</div>
                      <div className="font-mono text-emerald-700">{del.utrVerifiedAt}</div>
                    </div>
                  )}
                  {del.submittedIp && (
                    <div className="col-span-2">
                      <div className="text-[10px] font-mono uppercase text-[#57534E]">Submitter IP</div>
                      <div className="font-mono text-xs text-[#1C1917]">{del.submittedIp}</div>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-[#E7E0D6] space-y-2">
                  <div className="text-[10px] font-mono uppercase text-[#57534E]">
                    Attached Payment / SMS Screenshot
                  </div>
                  {del.hasPaymentProof ? (
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold text-[#1C1917] truncate">
                        {del.paymentProofName || 'Payment Receipt'}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={`/api/file?delegateId=${encodeURIComponent(del.delegateId)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#7B1123] hover:bg-[#5C1324] px-3 py-1.5 text-[11px] font-bold text-white"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>View Screenshot</span>
                        </a>
                        <a
                          href={`/api/file?delegateId=${encodeURIComponent(del.delegateId)}&download=1`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E0D6] bg-white hover:border-[#7B1123] px-3 py-1.5 text-[11px] font-bold text-[#7B1123]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download</span>
                        </a>
                      </div>
                    </div>
                  ) : (
                    <span className="text-[11px] text-[#78716C] italic">
                      No payment screenshot attached.
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-[#E7E0D6] bg-[#FAF8F5] p-4 grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[10px] font-mono uppercase text-[#57534E]">Presentation Role</div>
                  <div className="font-semibold text-[#1C1917]">{del.presentationType}</div>
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase text-[#57534E]">Registered At</div>
                  <div className="font-mono text-[#1C1917]">{del.registeredAt}</div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Quick Actions */}
        <div className="border-t border-[#E7E0D6] bg-[#FAF8F5] px-6 py-4 space-y-3">
          {sub && (
            <>
              {onSaveSimilarity && (
                <div className="rounded-xl border border-[#E7E0D6] bg-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono font-bold uppercase text-[#57534E]">
                      Similarity %
                    </span>
                    {typeof sub.similarityScore === 'number' && (
                      <span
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
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.1}
                      value={simInput}
                      onChange={(e) => setSimInput(e.target.value)}
                      placeholder="e.g. 9.5"
                      aria-label="Similarity percentage"
                      className="w-20 rounded-lg border border-[#E7E0D6] bg-[#FAF8F5] px-2 py-1 font-mono text-xs font-bold text-[#1C1917] focus:border-[#7B1123] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={savingSim || simInput.trim() === ''}
                      onClick={async () => {
                        const num = Number(simInput);
                        if (!Number.isFinite(num) || num < 0 || num > 100) {
                          addToast('Enter a valid similarity % between 0 and 100', 'error');
                          return;
                        }
                        setSavingSim(true);
                        try {
                          await onSaveSimilarity(sub.trackingId, num, num <= 15);
                        } finally {
                          setSavingSim(false);
                        }
                      }}
                      className="rounded-lg bg-[#7B1123] hover:bg-[#5C1324] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                    >
                      {savingSim ? 'Saving...' : 'Save %'}
                    </button>
                  </div>
                </div>
              )}
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono font-bold uppercase text-[#57534E]">
                  Set review stage (updates tracker and emails author)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {REVIEW_STAGES.map((item) => {
                    const active = subStatus === item.status;
                    return (
                      <button
                        key={item.status}
                        type="button"
                        onClick={() => onSetStatus(sub.trackingId, item.status)}
                        aria-pressed={active}
                        className={`rounded-xl px-2 py-2 text-[11px] font-bold border transition-all cursor-pointer ${
                          active
                            ? item.status === 'Accepted'
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                              : item.status === 'Under Review'
                              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                              : item.status === 'Plagiarism Check'
                              ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                              : 'bg-[#7B1123] text-white border-[#7B1123] shadow-xs'
                            : 'bg-white text-[#57534E] border-[#E7E0D6] hover:border-[#7B1123]/40'
                        }`}
                      >
                        {item.stageLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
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
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white hover:border-[#7B1123] px-3.5 py-2 text-xs font-bold text-[#7B1123] cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print Pass</span>
                </button>
                <a
                  href={`mailto:${encodeURIComponent(sub.email)}?subject=${encodeURIComponent(`ETIMS 2027 Manuscript Update - ${sub.trackingId}`)}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white hover:border-[#7B1123] px-3.5 py-2 text-xs font-bold text-[#1C1917]"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Email Author</span>
                </a>
                <button
                  type="button"
                  onClick={() => onDelete('submission', sub.trackingId, `${sub.paperTitle} (${sub.trackingId})`)}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-600 hover:text-white px-3 py-2 text-xs font-bold text-red-700 cursor-pointer transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </>
          )}

          {del && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={Boolean(del.rejectionReason)}
                onClick={() => onToggleUtr(del, delVerified)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white cursor-pointer ${
                  delVerified ? 'bg-amber-600 hover:bg-amber-700' : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{delVerified ? 'Mark Pending' : del.rejectionReason ? 'Awaiting corrected proof' : /desk|cash/i.test(del.paymentMode) ? 'Confirm cash received' : 'Verify UTR'}</span>
              </button>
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
                    utrVerified: delVerified,
                    registeredAt: del.registeredAt,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white hover:border-[#7B1123] px-3.5 py-2 text-xs font-bold text-[#7B1123] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Pass</span>
              </button>
              <button
                type="button"
                disabled={sendingEmail}
                onClick={async () => {
                  setSendingEmail(true);
                  const res = await sendDelegatePassEmail(del.delegateId);
                  setSendingEmail(false);
                  addToast(res.message, res.ok ? 'success' : 'error');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white hover:border-[#7B1123] hover:text-[#7B1123] disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-[#1C1917] cursor-pointer transition-colors"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>{sendingEmail ? 'Sending...' : 'Email Pass'}</span>
              </button>
              <button
                type="button"
                onClick={() => onDelete('delegate', del.delegateId, `${del.fullName} (${del.delegateId})`)}
                className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-600 hover:text-white px-3 py-2 text-xs font-bold text-red-700 cursor-pointer transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
