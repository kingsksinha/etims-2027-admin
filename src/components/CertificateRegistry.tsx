import { TemplateEditor } from './TemplateEditor';
import { CustomAward, type Design } from './CustomAward';
import { useMemo, useState } from 'react';
import { Award, ExternalLink } from 'lucide-react';
import QRCode from 'qrcode';
import type { StoredDelegate, StoredSubmission } from '../types';

function PreviewQrSvg({ url }: { url: string }) {
  const { size, rects } = useMemo(() => {
    const qr = QRCode.create(url, { errorCorrectionLevel: 'M' });
    const modules = qr.modules;
    const n = modules.size;
    const out: string[] = [];
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) {
        if (modules.get(r, c)) {
          out.push(`M${c + 2},${r + 2}h1v1h-1z`);
        }
      }
    }
    return { size: n + 4, rects: out.join('') };
  }, [url]);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="size-16 shrink-0 rounded bg-white p-0.5 border border-[#e5d8c8]"
      shapeRendering="crispEdges"
      role="img"
      aria-label="Certificate verification QR code"
    >
      <rect width={size} height={size} fill="#ffffff" />
      <path d={rects} fill="#1c1917" />
    </svg>
  );
}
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
            ? 'Eligible'
            : 'No manuscript';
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
        {['All', 'Eligible', 'No manuscript', 'Issued', 'Payment pending', 'Revoked'].map((label) => (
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
            <div className="my-5 break-words border-4 border-double border-[#b79045] bg-[#fffbef] px-5 py-6 text-center text-[#581227]">
              <div className="flex items-center justify-center gap-3 font-heading text-lg font-extrabold tracking-wide text-[#581227]">
                <img src="/assets/nsit-seal.png" alt="NSIT" className="size-10 object-contain" />
                <span>ETIMS 2027</span>
                <img src="/assets/etims-logo.png" alt="ETIMS" className="size-10 object-contain" />
              </div>
              <p className="mt-1 text-xs text-[#78182c]">
                Netaji Subhas Institute of Technology &middot; Bihta, Patna
              </p>
              <h3 className="my-3.5 font-heading text-xl font-bold">Certificate of Participation</h3>
              <p className="text-xs text-[#57534e]">This certifies that</p>
              <p className="mt-1 font-heading text-2xl font-extrabold text-[#581227]">
                {focus.d.certificate?.fullName || focus.d.fullName}
              </p>
              <p className="mt-1 text-sm font-medium text-[#581227]">
                {focus.d.certificate?.institution || focus.d.institution}
              </p>
              <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#57534e]">
                participated in the National Conference on Emerging Technologies, Innovation and Multidisciplinary Studies.
              </p>
              <div className="mt-5 flex items-end justify-between gap-3 border-t border-[#e5d8c8] pt-3.5 text-left">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold">
                    {focus.state === 'Issued'
                      ? 'Issued ' +
                        new Date(focus.d.certificate!.issuedAt).toLocaleDateString('en-GB', {
                          dateStyle: 'long',
                          timeZone: 'Asia/Kolkata',
                        })
                      : 'Preview only · Not valid'}
                  </p>
                  {focus.d.certificate?.id && (
                    <>
                      <code className="mt-0.5 block break-all font-mono text-[10.5px]">
                        {focus.d.certificate.id}
                      </code>
                      <p className="mt-0.5 text-[10.5px] text-[#78182c]">
                        Verify at etims--2027.vercel.app/certificate
                      </p>
                    </>
                  )}
                </div>
                {focus.state === 'Issued' && focus.d.certificate?.id ? (
                  <PreviewQrSvg
                    url={
                      'https://etims--2027.vercel.app/certificate?id=' +
                      encodeURIComponent(focus.d.certificate.id)
                    }
                  />
                ) : (
                  <span className="rounded border border-[#b79045] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#78182c]">
                    Sample
                  </span>
                )}
              </div>
            </div>}
            <p className="mb-4 break-words text-sm">
              {focus.paper?.paperTitle ||
                'No manuscript submitted — certificates are only issued to delegates with a submitted manuscript.'}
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
