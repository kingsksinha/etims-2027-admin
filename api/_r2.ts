import crypto from 'node:crypto';

function getR2Config() {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() || '';
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() || '';
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() || '';
  const bucket = process.env.R2_BUCKET?.trim() || '';
  return { accountId, accessKeyId, secretAccessKey, bucket };
}

export function hasR2Config(): boolean {
  const { accountId, accessKeyId, secretAccessKey, bucket } = getR2Config();
  return Boolean(accountId && accessKeyId && secretAccessKey && bucket);
}

function hmac(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function signR2Request(
  method: 'PUT' | 'GET' | 'DELETE',
  objectKey: string,
  payloadHashHex: string
): { url: string; headers: Record<string, string> } {
  const { accountId, accessKeyId, secretAccessKey, bucket } = getR2Config();
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const encodedKey = objectKey
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const canonicalUri = `/${encodeURIComponent(bucket)}/${encodedKey}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;

  const canonicalHeaders =
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHashHex}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHashHex,
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    crypto.createHash('sha256').update(canonicalRequest).digest('hex'),
  ].join('\n');

  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, 'auto');
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = hmac(kSigning, stringToSign).toString('hex');

  return {
    url: `https://${host}${canonicalUri}`,
    headers: {
      Host: host,
      'x-amz-date': amzDate,
      'x-amz-content-sha256': payloadHashHex,
      Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  };
}

export async function r2Put(objectKey: string, body: Buffer, contentType: string): Promise<boolean> {
  if (!hasR2Config()) return false;
  const payloadHashHex = crypto.createHash('sha256').update(body).digest('hex');
  const { url, headers } = signR2Request('PUT', objectKey, payloadHashHex);
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      ...headers,
      'Content-Type': contentType,
      'Content-Length': String(body.length),
    },
    body: new Uint8Array(body),
  });
  return res.ok;
}

export async function r2Get(objectKey: string): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (!hasR2Config()) return null;
  const emptyHash = crypto.createHash('sha256').update('').digest('hex');
  const { url, headers } = signR2Request('GET', objectKey, emptyHash);
  const res = await fetch(url, { method: 'GET', headers });
  if (!res.ok) return null;
  const ab = await res.arrayBuffer();
  return {
    buffer: Buffer.from(ab),
    contentType: res.headers.get('content-type') || 'application/octet-stream',
  };
}
