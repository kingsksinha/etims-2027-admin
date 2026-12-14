import './desk.css';
import { useState } from 'react';
import { Users, ReceiptIndianRupee, ScanLine, Award } from 'lucide-react';
const initial = [
  { name: 'Asha Rao', id: 'SAMPLE-01', fee: 1500, paid: true, attended: true, issued: true },
  { name: 'Kabir Sen', id: 'SAMPLE-02', fee: 800, paid: false, attended: false, issued: false },
  { name: 'Mira Das', id: 'SAMPLE-03', fee: 2500, paid: true, attended: false, issued: false },
];
export default function Presentation() {
  const [rows, setRows] = useState(initial);
  const [selected, setSelected] = useState(1);
  const person = rows[selected];
  const stats = [
    { label: 'Sample delegates', value: rows.length, Icon: Users },
    {
      label: 'Verified fees',
      value: '₹' + rows.reduce((n, r) => n + (r.paid ? r.fee : 0), 0).toLocaleString('en-IN'),
      Icon: ReceiptIndianRupee,
    },
    { label: 'Checked in', value: rows.filter((r) => r.attended).length, Icon: ScanLine },
    { label: 'Certificates', value: rows.filter((r) => r.issued).length, Icon: Award },
  ];
  function update(changes: Partial<typeof person>) {
    setRows(rows.map((r) => (r === person ? { ...r, ...changes } : r)));
  }
  return (
    <main className="desk-stage min-h-screen bg-[#faf7f2] pb-12 text-[#381522]">
      <header className="bg-[#540f23] text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8">
          <div>
            <p className="text-sm font-semibold text-[#ffdf94]">ETIMS 2027 · Presentation mode</p>
            <h1 className="mt-2 font-heading text-4xl sm:text-5xl">Registration desk</h1>
          </div>
          <button
            className="rounded-xl border border-white/50 px-4 py-3"
            onClick={() => {
              setRows(initial);
              setSelected(1);
            }}
          >
            Reset demo
          </button>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-5 py-7">
        <p className="mb-6 text-sm">
          Fictional records only. Changes stay on this screen and reset on reload.
        </p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-live="polite">
          {stats.map(({ label, value, Icon }, index) => (
            <div className="rounded-2xl border border-[#e7dac9] bg-white p-5" key={label}>
              <div
                className="desk-gauge"
                style={{
                  background:
                    'conic-gradient(var(--ink) ' +
                    (100 * Number(String(value).replace(/[^0-9]/g, ''))) /
                      (index === 1 ? rows.reduce((n, r) => n + r.fee, 0) : rows.length) +
                    '%,#eee8e3 0)',
                }}
              >
                <Icon />
              </div>
              <Icon className="hidden mb-5 text-[#8b2336]" />
              <b className="block text-2xl">{value}</b>
              {label}
            </div>
          ))}
        </div>
        <div className="mt-7 grid gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-[#e7dac9] bg-white p-5">
            <h2 className="mb-4 font-heading text-xl">Choose a delegate</h2>
            {rows.map((r, i) => (
              <button
                key={r.id}
                aria-pressed={selected === i}
                className="flex w-full items-center justify-between rounded-xl px-4 py-4 text-left aria-pressed:bg-[#faefdc]"
                onClick={() => setSelected(i)}
              >
                <span className="flex items-center gap-3">
                  <span className="desk-initials">
                    {r.name
                      .split(' ')
                      .map((n) => n[0])
                      .join('')}
                  </span>
                  <span>
                    <b>{r.name}</b>
                    <small className="block">{r.id}</small>
                  </span>
                </span>
                <span className="text-sm">
                  {r.issued ? 'Issued' : r.attended ? 'Attended' : r.paid ? 'Paid' : 'Payment due'}
                </span>
              </button>
            ))}
          </div>
          <section className="rounded-2xl bg-[#481123] p-7 text-white">
            <p className="text-sm text-[#f3d993]">Sample participation record</p>
            <h2 className="my-4 font-heading text-3xl">{person.name}</h2>
            <ol className="desk-flow">
              {['Payment', 'Check-in', 'Certificate'].map((label, i) => (
                <li key={label} data-complete={[person.paid, person.attended, person.issued][i]}>
                  <b>{[person.paid, person.attended, person.issued][i] ? '✓' : i + 1}</b>
                  {label}
                </li>
              ))}
            </ol>
            <p className="mb-6" aria-live="polite">
              {person.issued
                ? 'Sample certificate issued'
                : person.attended
                  ? 'Ready for a participation certificate'
                  : person.paid
                    ? 'Payment verified. Ready for check-in.'
                    : 'Desk payment pending'}
            </p>
            <button
              className="rounded-lg bg-[#ffdf94] px-5 py-3 font-semibold text-[#481123]"
              onClick={() =>
                update(
                  !person.paid
                    ? { paid: true }
                    : !person.attended
                      ? { attended: true }
                      : { issued: !person.issued },
                )
              }
            >
              {!person.paid
                ? 'Verify ₹' + person.fee
                : !person.attended
                  ? 'Check in for day 1'
                  : person.issued
                    ? 'Revoke sample certificate'
                    : 'Issue sample certificate'}
            </button>
            {person.paid&&!person.attended&&<button className="mt-3 block underline" onClick={()=>update({issued:!person.issued})}>{person.issued?'Revoke sample certificate':'Issue sample certificate'}</button>}
          </section>
        </div>
      </div>
    </main>
  );
}
