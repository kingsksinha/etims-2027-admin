import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';

const key = Buffer.from(process.env.ETIMS_BACKUP_KEY || '', 'hex');
if (key.length !== 32) throw Error('Set ETIMS_BACKUP_KEY to 64 random hex characters');
const core = ['etims2027:delegates', 'etims2027:submissions', 'etims2027:site_config'];
const filename = process.argv[3] || 'etims.enc';

async function get(name) {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url?.startsWith('https://') || !token) throw Error('Missing read credentials');
  const response = await fetch(new URL('/get/' + encodeURIComponent(name), url), {
    headers: { Authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw Error('Backup read failed ' + response.status);
  const data = await response.json();
  if (data.error || !(data.result === null || typeof data.result === 'string'))
    throw Error('Unexpected Redis response');
  return data.result;
}

async function snapshot() {
  const values = {};
  for (const name of core) values[name] = await get(name);
  if (values[core[0]] === null && values[core[1]] === null) throw Error('No collections found');
  const files = new Set();
  for (const row of JSON.parse(values[core[0]] ?? '[]')) {
    if (row.hasPhoto && !row.photoDataUrl) files.add('etims2027:delegate_photo:' + row.delegateId);
    for (const event of row.paymentHistory || []) {
      if (event.previousProof?.startsWith('etims2027:payment_proof:' + row.delegateId + ':revision:')) files.add(event.previousProof);
    }
    if (row.hasPaymentProof) files.add('etims2027:payment_proof:' + row.delegateId);
  }
  for (const row of JSON.parse(values[core[1]] ?? '[]')) {
    if (row.hasFile) files.add('etims2027:file:' + row.trackingId);
  }
  const pending = [...files];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (pending.length) {
        const name = pending.pop();
        values[name] = await get(name);
      }
    }),
  );
  for (const name of core) {
    if (values[name] !== (await get(name))) throw Error('Data changed during backup. Retry.');
  }
  return { version: 1, createdAt: new Date().toISOString(), values };
}

function decode(bytes) {
  const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  const plaintext = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
  return JSON.parse(gunzipSync(plaintext));
}

if (process.argv[2] === 'create') {
  const data = await snapshot();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(gzipSync(JSON.stringify(data))), cipher.final()]);
  writeFileSync(filename, Buffer.concat([iv, cipher.getAuthTag(), encrypted]), { flag: 'wx', mode: 0o600 });
} else if (!['verify', 'extract'].includes(process.argv[2])) {
  throw Error('Use create, verify or extract followed by the archive path');
}
const data = decode(readFileSync(filename));
if (data.version !== 1) throw Error('Unsupported archive');
if (process.argv[2] === 'extract') {
  writeFileSync(filename + '.private.json', JSON.stringify(data), { flag: 'wx', mode: 0o600 });
}
const missing = Object.entries(data.values).filter(([name, value]) => !core.includes(name) && value === null);
console.log('Verified archive', data.createdAt, 'Missing referenced files:', missing.length);
if (missing.length) process.exitCode = 1;
