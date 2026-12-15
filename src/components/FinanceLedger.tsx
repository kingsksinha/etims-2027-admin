import { useState } from 'react';
import type { StoredDelegate as Delegate } from '../types';
import { downloadExcelWorkbook } from '../utils/excelExport';
import { detectDuplicateUtrs, normalizeUtr } from '../utils/utrDedup';
import { accommodationResponse, parseFeeNumeric } from '../utils/etimsWorkbooks';
import { sendDelegatePassEmail } from '../utils/apiClient';
import { guardedFetch } from '../utils/apiGuard';

const money = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const desk = (d: Delegate) => /desk|cash/i.test(d.paymentMode);
const state = (d: Delegate) =>
  d.utrVerified
    ? desk(d)
      ? 'Cash collected'
      : 'Verified online'
    : d.rejectionReason
      ? 'Correction requested'
      : desk(d)
        ? 'Desk due'
        : 'Pending review';
function dateKey(raw = '') {
  if (/^\d{4}-\d\d-\d\d/.test(raw)) {
    const time = Date.parse(raw);
    return Number.isFinite(time)
      ? new Date(time).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
      : '';
  }
  const m = raw.match(/^(\d{1,2})[ /.-]([A-Za-z]+|\d{1,2})[ /.-](\d{4})/);
  if (!m) return '';
  const month =
    Number(m[2]) ||
    'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(m[2].slice(0, 3).toLowerCase()) + 1;
  return month ? [m[3], String(month).padStart(2, '0'), m[1].padStart(2, '0')].join('-') : '';
}
const collected = (d: Delegate) => (d.utrVerified ? dateKey(d.verifiedAtIso || d.utrVerifiedAt) : '');
const registered = (d: Delegate) => dateKey(d.registeredAtIso || d.registeredAt);
const total = (rows: Delegate[]) => rows.reduce((sum, d) => sum + parseFeeNumeric(d.feeAmount), 0);
function breakdown(rows: Delegate[], key: (d: Delegate) => string) {
  const groups = new Map<string, Delegate[]>();
  for (const d of rows) {
    const label = key(d) || 'Unrecorded';
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(d);
  }
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, list]) => ({
      label,
      count: list.length,
      fees: total(list),
      paid: total(list.filter((d) => d.utrVerified)),
      cash: total(list.filter((d) => d.utrVerified && desk(d))),
    }));
}
export default function FinanceLedger({
  delegates,
  refresh,
  open,
}: {
  delegates: Delegate[];
  refresh: () => Promise<unknown>;
  open: (d: Delegate) => void;
}) {
  const [from, start] = useState(''),
    [to, end] = useState(''),
    [basis, setBasis] = useState('Registration');
  const [status, filter] = useState('All payments'),
    [query, search] = useState(''),
    [detail, select] = useState('');
  const [message, notify] = useState(''),
    [busy, working] = useState(false),
    [reason, setReason] = useState('');
  const [page, go] = useState(0);
  const duplicates = detectDuplicateUtrs(delegates);
  const duplicate = (d: Delegate) => duplicates.has(normalizeUtr(d.utrNumber));
  const rows = delegates.filter((d) => {
    const date = basis === 'Registration' ? registered(d) : collected(d);
    return (
      (basis === 'Registration' || d.utrVerified) &&
      (!from || date >= from) &&
      (!to || (date && date <= to)) &&
      (status === 'All payments' ||
        status === state(d) ||
        (status === 'Duplicate references' && duplicate(d))) &&
      [d.fullName, d.delegateId, d.utrNumber, d.payerName, d.category]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    );
  });
  const verified = rows.filter((d) => d.utrVerified);
  const fees = total(rows),
    paid = total(verified),
    cash = total(verified.filter(desk));
  const categories = breakdown(rows, (d) => d.category),
    daily = breakdown(verified, collected);
  const duplicateCount = new Set(rows.filter(duplicate).map((d) => normalizeUtr(d.utrNumber))).size;
  const review = total(rows.filter((d) => state(d) === 'Pending review'));
  const current = Math.min(page, Math.max(0, Math.ceil(rows.length / 12) - 1));
  const selected = rows.find((d) => d.delegateId === detail);
  const metrics: [string, number][] = [
    ['Expected', fees],
    ['Verified', paid],
    ['Cash collected', cash],
    ['Pending review', review],
    ['Outstanding', fees - paid],
  ];
  function exportReport() {
    const subtitle = [basis + ' dates (IST)', from || 'Beginning', to || 'Today', status, query].join(' · ');
    downloadExcelWorkbook('ETIMS-2027-Reconciliation.xlsx', [
      {
        name: 'Accounts',
        title: 'ETIMS 2027 • Reconciliation',
        subtitle,
        headers: ['Measure', 'INR'],
        rows: metrics.map(([label, value]) => [label, { value, currency: true }]),
      },
      {
        name: 'Ledger',
        title: 'Delegate ledger',
        subtitle,
        headers: [
          'Pass',
          'Name',
          'Registered',
          'Category',
          'Fee',
          'Payment',
          'Payer',
          'Reference',
          'Duplicate',
          'Status',
          'Verification day',
          'Reason',
          'Receipt',
          'Accommodation Requested',
        ],
        rows: rows.map((d) => [
          d.delegateId,
          d.fullName,
          registered(d),
          d.category,
          { value: parseFeeNumeric(d.feeAmount), currency: true },
          d.paymentMode,
          d.payerName,
          d.utrNumber,
          duplicate(d) ? 'Yes' : '',
          state(d),
          collected(d),
          d.rejectionReason,
          d.utrVerified ? 'RCPT-' + d.delegateId.replace(/^ETIMS27-/, '') : '',
          accommodationResponse(d),
        ]),
      },
      ...[categories, daily].map((groups, i) => ({
        name: i ? 'Daily' : 'Categories',
        title: i ? 'Daily collections' : 'Registration categories',
        subtitle,
        headers: [i ? 'Verification day' : 'Category', 'Count', 'Fees', 'Verified', 'Cash', 'Outstanding'],
        rows: groups.map((g) => [g.label, g.count, g.fees, g.paid, g.cash, g.fees - g.paid]),
      })),
      {
        name: 'History',
        title: 'Payment history for selected passes',
        subtitle,
        headers: ['Pass', 'Event', 'Time (UTC)', 'Operator', 'Reference', 'Reason'],
        rows: rows.flatMap((d) =>
          (d.paymentHistory || []).map((h) => [d.delegateId, h.action, h.at, h.by, h.reference, h.reason]),
        ),
      },
    ]);
  }
  async function act(d: Delegate, action: string) {
    working(true);
    notify('');
    try {
      if (action === 'email') {
        const result = await sendDelegatePassEmail(d.delegateId);
        notify(result.message);
      } else {
        const resp = await guardedFetch('/api/delegates', {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            delegateId: d.delegateId,
            paymentVersion: d.paymentVersion,
            ...(action === 'reject' ? { rejectReason: reason } : { utrVerified: true }),
          }),
        });
        const data = await resp.json();
        notify(
          resp.ok
            ? data.receiptEmailSent
              ? 'Saved and emailed.'
              : 'Saved. Email delivery was not confirmed.'
            : data.message || 'Unable to update payment.',
        );
      }
      setReason('');
      await refresh();
    } catch {
      notify('Unable to confirm the result. Refresh before trying again.');
    } finally {
      working(false);
    }
  }
  const button =
    'rounded-lg border border-stone-300 bg-white px-3 py-2 font-semibold text-[#7B1123] disabled:opacity-50 cursor-pointer';
  return (
    <details className="border-b border-stone-200 text-sm text-stone-800">
      <summary className="cursor-pointer bg-[#5C1324] px-5 py-4 text-white font-semibold">
        Finance &amp; reconciliation · {money(total(delegates.filter((d) => d.utrVerified)))} collected across
        all registrations
      </summary>
      <div className="p-4 sm:p-6 space-y-5">
        <div
          className="flex flex-wrap items-end gap-2 [&_label]:grid [&_label]:gap-1 [&_input]:border [&_select]:border [&_input]:rounded-lg [&_select]:rounded-lg [&_input]:p-2 [&_select]:p-2 [&_input]:border-stone-300 [&_select]:border-stone-300"
          onChange={() => go(0)}
        >
          <label>
            Date basis (IST)
            <select value={basis} onChange={(e) => setBasis(e.target.value)}>
              <option>Registration</option>
              <option>Verification</option>
            </select>
          </label>
          <label>
            From
            <input type="date" value={from} max={to} onChange={(e) => start(e.target.value)} />
          </label>
          <label>
            Through
            <input type="date" value={to} min={from} onChange={(e) => end(e.target.value)} />
          </label>
          <label>
            Status
            <select value={status} onChange={(e) => filter(e.target.value)}>
              {[
                'All payments',
                'Verified online',
                'Cash collected',
                'Pending review',
                'Desk due',
                'Correction requested',
                'Duplicate references',
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Find a payment
            <input value={query} onChange={(e) => search(e.target.value)} placeholder="Name, UTR or pass" />
          </label>
          <button
            className={button}
            onClick={() => {
              start('');
              end('');
              search('');
              filter('All payments');
              setBasis('Registration');
              go(0);
            }}
          >
            Reset
          </button>
          <button disabled={!rows.length} className={button} onClick={exportReport}>
            Export Excel
          </button>
        </div>
        <div className="bg-[#FAF8F5] rounded-xl p-4">
          <dl className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {metrics.map(([label, n]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd className="text-xl font-semibold text-[#7B1123] tabular-nums">{money(n)}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 bg-stone-200 rounded-full overflow-hidden">
            <div className="h-2 bg-[#BF982E]" style={{ width: (fees ? (100 * paid) / fees : 0) + '%' }} />
          </div>
          <p className="pt-2 text-xs">
            {verified.length} of {rows.length} payments verified · {duplicateCount} duplicate references ·
            Verified totals include cash. Outstanding includes payments pending review.
          </p>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          {[categories, daily].map((groups, i) => (
            <div className="max-h-52 overflow-auto" key={i}>
              <h3 className="font-bold mb-2">{i ? 'Daily collections' : 'Fees by category'}</h3>
              <table className="w-full text-right text-xs tabular-nums">
                <thead>
                  <tr>
                    <th className="text-left">{i ? 'Verification day' : 'Category'}</th>
                    <th>Count</th>
                    <th>{i ? 'Cash' : 'Expected'}</th>
                    <th>Verified</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g) => (
                    <tr className="border-t border-stone-200" key={g.label}>
                      <td className="text-left py-2">{g.label}</td>
                      <td>{g.count}</td>
                      <td>{money(i ? g.cash : g.fees)}</td>
                      <td>{money(g.paid)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!groups.length && <p>No matching records.</p>}
            </div>
          ))}
        </div>
        <p role="status" className="text-[#7B1123] font-semibold">
          {message}
        </p>
        {selected && (
          <section className="p-4 rounded-xl border border-[#BF982E] space-y-3">
            <h3 className="font-semibold">
              {selected.fullName} · {selected.delegateId} · {money(parseFeeNumeric(selected.feeAmount))}
            </h3>
            <p>
              {selected.paymentMode} · {selected.payerName} {selected.utrNumber} · {state(selected)}{' '}
              {selected.rejectionReason}
            </p>
            {duplicate(selected) && (
              <p className="text-red-700">
                This reference is also recorded on another pass. Review both payments before verification.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button className={button} onClick={() => open(selected)}>
                View delegate &amp; proof
              </button>
              {selected.utrVerified ? (
                <button className={button} disabled={busy} onClick={() => act(selected, 'email')}>
                  Reissue receipt by email
                </button>
              ) : (
                !selected.rejectionReason && (
                  <>
                    <button
                      className={button}
                      disabled={busy || duplicate(selected)}
                      onClick={() => {
                        if (
                          window.confirm(
                            'Confirm payment of ' + selected.feeAmount + ' for ' + selected.fullName + '?',
                          )
                        )
                          void act(selected, 'verify');
                      }}
                    >
                      {desk(selected) ? 'Confirm cash received' : 'Verify payment'}
                    </button>
                    {!desk(selected) && (
                      <>
                        <input
                          className="border rounded-lg px-3 py-2 flex-1 min-w-44"
                          placeholder="Reason sent to delegate"
                          aria-label="Correction reason"
                          maxLength={300}
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                        />
                        <button
                          className={button}
                          disabled={busy || reason.trim().length < 3}
                          onClick={() => act(selected, 'reject')}
                        >
                          Request corrected proof
                        </button>
                      </>
                    )}
                  </>
                )
              )}
              <button className={button} onClick={() => select('')}>
                Close
              </button>
            </div>
            {selected.paymentHistory?.map((h, i) => (
              <p key={i} className="text-xs">
                {new Date(h.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST · {h.action} ·{' '}
                {h.by} {h.reference} {h.reason}
              </p>
            ))}
          </section>
        )}
        <div className="flex justify-between items-center">
          <h3 className="font-semibold">Payment ledger · {rows.length} matches</h3>
          <div>
            <button className={button} disabled={!current} onClick={() => go(current - 1)}>
              Previous
            </button>{' '}
            <button
              className={button}
              disabled={(current + 1) * 12 >= rows.length}
              onClick={() => go(current + 1)}
            >
              Next
            </button>
          </div>
        </div>
        {rows.slice(current * 12, current * 12 + 12).map((d) => (
          <button
            key={d.delegateId}
            className="w-full break-words grid grid-cols-2 md:grid-cols-4 items-center text-left border-b border-stone-200 py-2 gap-2 hover:bg-amber-50 cursor-pointer"
            onClick={() => {
              select(d.delegateId);
              setReason('');
              notify('');
            }}
          >
            <span>
              {d.fullName}
              <small className="block">{d.delegateId}</small>
            </span>
            <span>
              {d.utrNumber || d.paymentMode}{' '}
              {duplicate(d) && <strong className="text-red-700">Duplicate</strong>}
            </span>
            <span>{state(d)}</span>
            <strong className="text-right text-[#7B1123]">{d.feeAmount} ›</strong>
          </button>
        ))}
      </div>
    </details>
  );
}
