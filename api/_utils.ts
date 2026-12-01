import crypto from 'node:crypto';

export const COOKIE_NAME = 'etims_admin_token';
export const KV_DELEGATES_KEY = 'etims2027:delegates';
export const KV_SUBMISSIONS_KEY = 'etims2027:submissions';
export const KV_AUDIT_KEY = 'etims2027:audit_log';

function getJwtSecret(): string {
  return process.env.JWT_SECRET || 'etims2027-admin-local-dev-secret-change-in-vercel';
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const pad = 4 - (input.length % 4 || 4);
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(pad === 4 ? 0 : pad);
  return Buffer.from(b64, 'base64').toString('utf8');
}

export function signJwt(payload: { email: string; role: string }, ttlSeconds = 60 * 60 * 8): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(JSON.stringify({ ...payload, iat: now, exp: now + ttlSeconds }));
  const sig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${body}.${sig}`;
}

export function verifyJwt(token: string): { email: string; role: string; exp: number } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = crypto
      .createHmac('sha256', getJwtSecret())
      .update(`${header}.${body}`)
      .digest('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');

    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const decoded = JSON.parse(base64UrlDecode(body));
    if (!decoded || typeof decoded.exp !== 'number' || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function getSession(req: any): { email: string; role: string } | null {
  const cookieHeader = String(req.headers?.cookie || '');
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`));
  const cookieToken = match ? decodeURIComponent(match[1]) : '';
  const authHeader = String(req.headers?.authorization || '');
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = cookieToken || bearerToken;
  if (!token) return null;
  return verifyJwt(token);
}

export function setAdminCors(req: any, res: any): void {
  const allowedOrigin = process.env.ADMIN_CORS_ORIGIN || req.headers?.origin || '';
  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,POST,DELETE');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

export function hasKvConfig(): boolean {
  return Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
}

// Local dev-only sample records when running outside Vercel with no KV env configured
const LOCAL_DEV_STORE: Record<string, any[]> = {
  [KV_DELEGATES_KEY]: [
    {
      delegateId: 'ETIMS27-FAC-3041',
      fullName: 'Dr. Ananya Mishra',
      email: 'ananya.mishra@iitp.ac.in',
      phone: '+91 99341 55410',
      institution: 'IIT Patna',
      category: 'Faculty / Academicians',
      badge: 'Faculty Delegate',
      feeAmount: '₹ 2,500',
      presentationType: 'Presenting Author (Oral / Poster)',
      paymentMode: 'UPI QR Transfer',
      utrNumber: '432819045612',
      registeredAt: '20 Nov 2026, 11:20 am',
      utrVerified: true,
    },
    {
      delegateId: 'ETIMS27-RES-6190',
      fullName: 'Amit Kumar Singh',
      email: 'amit.phd@beu.ac.in',
      phone: '+91 82104 99012',
      institution: 'Bihar Engineering University',
      category: 'Research Scholars / PG Students',
      badge: 'Research Scholar',
      feeAmount: '₹ 1,500',
      presentationType: 'Presenting Author (Oral / Poster)',
      paymentMode: 'Institutional NEFT / RTGS',
      utrNumber: 'SBIN26327891',
      registeredAt: '22 Nov 2026, 04:05 pm',
      utrVerified: false,
    },
  ],
  [KV_SUBMISSIONS_KEY]: [
    {
      trackingId: 'ETIMS27-TR01-8421',
      authorName: 'Dr. Priya Sharma',
      email: 'priya.sharma@nitp.ac.in',
      phone: '+91 98350 11223',
      institution: 'NIT Patna, Dept. of CSE',
      trackId: 'track-1',
      trackTitle: 'Computer Science and Artificial Intelligence',
      paperTitle: 'Federated Vision Transformers for Rural Healthcare Diagnostics',
      fileName: 'ETIMS27_Blind_Manuscript.pdf',
      fileSize: '2.45 MB',
      submittedAt: '19 Nov 2026',
      reviewStatus: 'Under Review',
    },
    {
      trackingId: 'ETIMS27-TR02-5104',
      authorName: 'Er. Rahul Verma',
      email: 'r.verma@nsiterp.in',
      phone: '+91 94310 77889',
      institution: 'NSIT Bihta, Dept. of Civil Engg.',
      trackId: 'track-2',
      trackTitle: 'Civil Engineering and Infrastructure',
      paperTitle: 'Geopolymer Concrete Performance Under Floodplain Soil Conditions in Bihar',
      fileName: 'Geopolymer_Blind_Paper.pdf',
      fileSize: '3.12 MB',
      submittedAt: '21 Nov 2026',
      reviewStatus: 'Accepted',
    },
  ],
};

async function kvRequest(path: string, init?: { method?: string; body?: string }): Promise<any> {
  const baseUrl = process.env.KV_REST_API_URL?.replace(/\/$/, '');
  const token = process.env.KV_REST_API_TOKEN;
  if (!baseUrl || !token) return null;

  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });
  if (!res.ok) throw new Error(`KV error ${res.status}`);
  return res.json();
}

export async function listKvArray(kvKey: string): Promise<any[]> {
  if (!hasKvConfig()) {
    if (!process.env.VERCEL) return LOCAL_DEV_STORE[kvKey] || [];
    return [];
  }
  const data = await kvRequest(`/get/${encodeURIComponent(kvKey)}`);
  if (!data?.result) return [];
  const parsed = typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
  return Array.isArray(parsed) ? parsed : [];
}

export async function patchKvItem(
  kvKey: string,
  idField: string,
  idValue: string,
  patch: Record<string, any>
): Promise<any | null> {
  if (!hasKvConfig()) {
    if (!process.env.VERCEL) {
      let matched: any = null;
      LOCAL_DEV_STORE[kvKey] = (LOCAL_DEV_STORE[kvKey] || []).map((item) => {
        if (item[idField] !== idValue) return item;
        matched = { ...item, ...patch };
        return matched;
      });
      return matched;
    }
    return null;
  }
  const existing = await listKvArray(kvKey);
  let matched: any = null;
  const updated = existing.map((item) => {
    if (item[idField] !== idValue) return item;
    matched = { ...item, ...patch };
    return matched;
  });
  if (matched) {
    await kvRequest(`/set/${encodeURIComponent(kvKey)}`, {
      method: 'POST',
      body: JSON.stringify(updated),
    });
  }
  return matched;
}

export async function appendKvAuditEntry(entry: any, maxEntries = 100): Promise<any[]> {
  if (!hasKvConfig()) {
    if (!process.env.VERCEL) {
      const current = LOCAL_DEV_STORE[KV_AUDIT_KEY] || [];
      const next = [entry, ...current].slice(0, maxEntries);
      LOCAL_DEV_STORE[KV_AUDIT_KEY] = next;
      return next;
    }
    return [];
  }
  const existing = await listKvArray(KV_AUDIT_KEY);
  const next = [entry, ...existing].slice(0, maxEntries);
  await kvRequest(`/set/${encodeURIComponent(KV_AUDIT_KEY)}`, {
    method: 'POST',
    body: JSON.stringify(next),
  });
  return next;
}
