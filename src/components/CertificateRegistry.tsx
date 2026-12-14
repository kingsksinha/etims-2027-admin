import { TemplateEditor } from './TemplateEditor';
import { CustomAward, type Design } from './CustomAward';
import { useState } from 'react';
import { Award, ExternalLink } from 'lucide-react';
import type { StoredDelegate, StoredSubmission } from '../types';
export default function CertificateRegistry({
  delegates,
  submissions,
  manage,
}: {
  delegates: StoredDelegate[];
  submissions: StoredSubmission[];
  manage: (d: StoredDelegate) => void;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const [design,setDesign]=useState<Design|null>(null);
  const [selected, setSelected] = useState('');
  const key = (id: string, email: string) => JSON.stringify([id, email?.trim().toLowerCase()]);
  const manuscripts = new Map(submissions.map((s) => [key(s.trackingId, s.email), s]));
  const records = delegates.map((d) => {
    const paper = manuscripts.get(key(d.delegateId, d.email));
    const state = d.certificate?.revokedAt
      ? 'Revoked'
      : !d.utrVerified
        ? 'Payment pending'
        : d.certificate
          ? 'Issued'
          : paper
            ? 'Bulk eligible'
            : 'Individual only';
    return { d, paper, state };
  });
  const visible = records.filter(
    ({ d, paper, state }) =>
      (filter === 'All' || state === filter) &&
      [d.delegateId, d.fullName, d.email, d.institution, d.certificate?.id, paper?.paperTitle]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const focus = visible.find((r) => r.d.delegateId === selected) || visible[0];
  const control = 'rounded-xl border border-[#d9cdbd] bg-white px-4 py-3 text-sm';
  return (
    <div className="space-y-5">
      <TemplateEditor onChange={setDesign} delegate={focus?.d}/>
      <div className="flex flex-wrap gap-2">
        {['All', 'Bulk eligible', 'Individual only', 'Issued', 'Payment pending', 'Revoked'].map((label) => (
          <button
            key={label}
            aria-pressed={filter === label}
            className={control + ' cursor-pointer aria-pressed:bg-[#581227] aria-pressed:text-white'}
            onClick={() => setFilter(label)}
          >
            {label} · {label === 'All' ? records.length : records.filter((r) => r.state === label).length}
          </button>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <section className="min-w-0 rounded-2xl border border-[#e5d8c8] bg-white p-4">
          <input
            className={control + ' w-full'}
            type="search"
            aria-label="Search certificates"
            placeholder="Name, pass ID, paper or certificate ID"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="mt-3 max-h-[490px] overflow-y-auto">
            {visible.map(({ d, state }) => (
              <button
                key={d.delegateId}
                aria-pressed={d === focus.d}
                onClick={() => setSelected(d.delegateId)}
                className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 rounded-lg p-3 text-left hover:bg-stone-50 aria-pressed:bg-[#fbefda]"
              >
                <span className="min-w-0 break-words text-sm font-bold">
                  {d.fullName}
                  <small className="block font-mono font-normal">{d.delegateId}</small>
                </span>
                <span
                  className={
                    state === 'Issued'
                      ? 'text-xs font-semibold text-emerald-700'
                      : 'text-xs font-semibold text-[#78182c]'
                  }
                >
                  {state}
                </span>
              </button>
            ))}
            {!visible.length && <p className="p-5 text-sm">No matching delegates.</p>}
          </div>
        </section>
        {focus && (
          <section className="min-w-0 rounded-2xl border border-[#e5d8c8] bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-heading text-xl">Certificate preview</h2>
              <span className="text-sm">{focus.state}</span>
            </div>
            {focus.d.certificate?.templateId || (!focus.d.certificate && design) ?
            <CustomAward key={focus.d.certificate?.id || focus.d.delegateId} award={focus.d.certificate || focus.d}
              design={focus.d.certificate ? undefined : design || undefined}
              endpoint={'/api/delegates?template='+focus.d.certificate?.templateId}/> :
            <div className="my-5 break-words border-4 border-double border-[#b79045] bg-[#fffbef] px-4 py-7 text-center text-[#581227]">
              <img src="/assets/etims-logo.png" alt="" className="mx-auto mb-3 size-14" />
              <p className="text-sm">ETIMS 2027 · NSIT Bihta</p>
              <h3 className="my-4 font-heading text-xl">Certificate of Participation</h3>
              <p className="font-heading text-2xl italic">
                {focus.d.certificate?.fullName || focus.d.fullName}
              </p>
              <p className="mt-2 text-sm">{focus.d.certificate?.institution || focus.d.institution}</p>
              <p className="mt-5 text-xs font-bold">
                {focus.state === 'Issued'
                  ? 'Issued ' +
                    new Date(focus.d.certificate!.issuedAt).toLocaleDateString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                    })
                  : 'Preview only · Not valid'}
              </p>
              <p className="mt-1 break-all font-mono text-xs">{focus.d.certificate?.id}</p>
            </div>}
            <p className="mb-4 break-words text-sm">
              {focus.paper?.paperTitle ||
                'No linked manuscript. Individual issuance requires verified payment.'}
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => manage(focus.d)}
                className="flex cursor-pointer items-center gap-2 rounded-xl bg-[#581227] px-4 py-3 text-sm font-bold text-white"
              >
                <Award size={17} />
                Manage certificate
              </button>
              {focus.state === 'Issued' && (
                <a
                  className="flex items-center gap-2 text-sm font-bold text-[#701729]"
                  target="_blank"
                  rel="noreferrer"
                  href={
                    'https://etims--2027.vercel.app/certificate?id=' +
                    encodeURIComponent(focus.d.certificate!.id)
                  }
                >
                  Verify & print <ExternalLink size={15} />
                </a>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
