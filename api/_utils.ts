import crypto from 'node:crypto';

export const COOKIE_NAME = 'etims_admin_token';
export const KV_DELEGATES_KEY = 'etims2027:delegates';
export const KV_SUBMISSIONS_KEY = 'etims2027:submissions';
export const KV_AUDIT_KEY = 'etims2027:audit_log';
export const KV_REVIEWER_AUDIT_KEY = 'etims2027:reviewer_audit_log';
export const KV_SITE_CONFIG_KEY = 'etims2027:site_config';
export const KV_FACULTY_KEY = 'etims2027:faculty_users';

export type FacultyPermission = 'overview' | 'delegates' | 'submissions' | 'checkin' | 'cms' | 'broadcast' | 'audit';

export interface SessionPayload {
  email: string;
  role: string;
  name?: string;
  isSuperAdmin?: boolean;
  permissions?: string[];
  jti?: string;
  iat?: number;
  exp?: number;
}

export function getClientIp(req: any): string {
  const fwd = req.headers?.['x-forwarded-for'];
  const first = Array.isArray(fwd) ? fwd[0] : typeof fwd === 'string' ? fwd.split(',')[0] : '';
  const realIp = typeof req.headers?.['x-real-ip'] === 'string' ? req.headers['x-real-ip'] : '';
  return (first || realIp || req.socket?.remoteAddress || 'unknown').trim();
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function isProductionEnv(): boolean {
  return process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) return secret;
  if (isProductionEnv()) {
    throw new Error('JWT_SECRET environment variable is required in production.');
  }
  return 'etims2027-admin-local-dev-secret-change-in-vercel';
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

export function signJwt(
  payload: Omit<SessionPayload, 'exp' | 'iat' | 'jti'>,
  ttlSeconds = 60 * 60 * 8
): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const jti = crypto.randomUUID();
  const body = base64UrlEncode(JSON.stringify({ ...payload, jti, iat: now, exp: now + ttlSeconds }));
  const sig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${body}.${sig}`;
}

export function verifyJwt(token: string): SessionPayload | null {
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

export function getSession(req: any): SessionPayload | null {
  const cookieHeader = String(req.headers?.cookie || '');
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`));
  const cookieToken = match ? decodeURIComponent(match[1]) : '';
  const authHeader = String(req.headers?.authorization || '');
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = cookieToken || bearerToken;
  if (!token) return null;
  return verifyJwt(token);
}

const LOCAL_REVOKED_JTIS = new Map<string, number>();
const LOCAL_REVOKED_USERS = new Map<string, number>();

export async function revokeJwt(session: SessionPayload | null): Promise<void> {
  if (!session?.jti) return;
  const now = Math.floor(Date.now() / 1000);
  const ttlSec = Math.max(60, (session.exp || now + 28800) - now);
  if (!hasKvConfig()) {
    LOCAL_REVOKED_JTIS.set(session.jti, now + ttlSec);
    return;
  }
  await kvRequest(`/set/${encodeURIComponent(`etims2027:revoked_jti:${session.jti}`)}?EX=${ttlSec}`, {
    method: 'POST',
    body: JSON.stringify(1),
  }).catch(() => {});
}

export async function revokeUserSessions(email: string): Promise<void> {
  const norm = String(email || '').trim().toLowerCase();
  if (!norm) return;
  const now = Math.floor(Date.now() / 1000);
  if (!hasKvConfig()) {
    LOCAL_REVOKED_USERS.set(norm, now);
    return;
  }
  await kvRequest(`/set/${encodeURIComponent(`etims2027:revoked_user_before:${norm}`)}?EX=${60 * 60 * 8}`, {
    method: 'POST',
    body: JSON.stringify(now),
  }).catch(() => {});
}

export async function getActiveSession(req: any): Promise<SessionPayload | null> {
  const session = getSession(req);
  if (!session) return null;
  const email = String(session.email || '').trim().toLowerCase();
  const iat = Number(session.iat || 0);

  if (!hasKvConfig()) {
    if (session.jti && (LOCAL_REVOKED_JTIS.get(session.jti) || 0) > Math.floor(Date.now() / 1000)) {
      return null;
    }
    const revokedBefore = LOCAL_REVOKED_USERS.get(email) || 0;
    if (revokedBefore > 0 && iat <= revokedBefore) return null;
    return session;
  }

  try {
    const cmds: any[] = [['GET', `etims2027:revoked_user_before:${email}`]];
    if (session.jti) cmds.push(['GET', `etims2027:revoked_jti:${session.jti}`]);
    const reply = await kvRequest('/pipeline', {
      method: 'POST',
      body: JSON.stringify(cmds),
    });
    const userBefore = Number(reply?.[0]?.result || 0);
    if (userBefore > 0 && iat <= userBefore) return null;
    if (session.jti && reply?.[1]?.result) return null;
  } catch {
    // Allow valid signed JWT if Redis is momentarily unavailable
  }
  return session;
}

export function setAdminCors(req: any, res: any): void {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Vary', 'Origin');
  const requestOrigin = typeof req.headers?.origin === 'string' ? req.headers.origin : '';
  const configuredOrigin = process.env.ADMIN_CORS_ORIGIN?.trim();
  const hostOrigin = req.headers?.host ? `https://${req.headers.host}` : '';
  const isAllowed =
    (configuredOrigin && requestOrigin === configuredOrigin) ||
    (hostOrigin && requestOrigin === hostOrigin) ||
    (!isProductionEnv() && /^https?:\/\/localhost(:\d+)?$/.test(requestOrigin));

  if (isAllowed && requestOrigin) {
    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,POST,PUT,DELETE');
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

export async function kvRequest(path: string, init?: { method?: string; body?: string }): Promise<any> {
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
  const reply = await res.json();
  if (path === '/pipeline' && Array.isArray(reply) && reply.every(item => !item.error)) return reply;
  if (!reply || reply.error || !('result' in reply)) throw new Error('KV command failed');
  return reply;
}

export async function getKvValue<T = any>(key: string): Promise<T | null> {
  if (!hasKvConfig()) return null;
  try {
    const data = await kvRequest(`/get/${encodeURIComponent(key)}`);
    if (!data?.result) return null;
    if (typeof data.result === 'string') {
      try {
        return JSON.parse(data.result) as T;
      } catch {
        return data.result as unknown as T;
      }
    }
    return data.result as T;
  } catch {
    return null;
  }
}

const LOCAL_RATE_LIMIT = new Map<string, { count: number; resetAt: number }>();

export async function checkLoginRateLimit(ip: string): Promise<{ allowed: boolean; retryAfterSec?: number }> {
  const maxAttempts = 10;
  const windowSec = 15 * 60;
  const key = `etims2027:ratelimit:login:${ip}`;

  if (!hasKvConfig()) {
    const now = Date.now();
    const entry = LOCAL_RATE_LIMIT.get(key);
    if (!entry || entry.resetAt <= now) return { allowed: true };
    if (entry.count >= maxAttempts) {
      return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
    }
    return { allowed: true };
  }

  try {
    const data = await kvRequest(`/get/${encodeURIComponent(key)}`);
    const count = data?.result ? parseInt(String(data.result), 10) : 0;
    if (count >= maxAttempts) {
      return { allowed: false, retryAfterSec: windowSec };
    }
    return { allowed: true };
  } catch {
    return { allowed: true };
  }
}

export async function recordFailedLogin(ip: string): Promise<void> {
  const windowSec = 15 * 60;
  const key = `etims2027:ratelimit:login:${ip}`;

  if (!hasKvConfig()) {
    const now = Date.now();
    const entry = LOCAL_RATE_LIMIT.get(key);
    if (!entry || entry.resetAt <= now) {
      LOCAL_RATE_LIMIT.set(key, { count: 1, resetAt: now + windowSec * 1000 });
    } else {
      entry.count += 1;
    }
    return;
  }

  try {
    await kvRequest(`/incr/${encodeURIComponent(key)}`, { method: 'POST' });
    await kvRequest(`/expire/${encodeURIComponent(key)}/${windowSec}`, { method: 'POST' });
  } catch {
    // ignore rate-limit write errors
  }
}

export async function clearFailedLogins(ip: string): Promise<void> {
  const key = `etims2027:ratelimit:login:${ip}`;
  if (!hasKvConfig()) {
    LOCAL_RATE_LIMIT.delete(key);
    return;
  }
  try {
    await kvRequest(`/del/${encodeURIComponent(key)}`, { method: 'POST' });
  } catch {
    // ignore
  }
}

export async function listKvArray(kvKey: string): Promise<any[]> {
  if (!hasKvConfig()) {
    if (!isProductionEnv()) return LOCAL_DEV_STORE[kvKey] || [];
    return [];
  }
  const data = await kvRequest(`/get/${encodeURIComponent(kvKey)}`);
  if (!data?.result) return [];
  const parsed = typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
  return Array.isArray(parsed) ? parsed : [];
}

// The callback can run more than once. Send emails only after this resolves.
export async function mutateCollection<T>(
  key: string,
  change: (rows: any[]) => { next?: any[]; result: T },
  removeKeys: string[] = [],
  expectedSubmissions?: any[]
): Promise<T> {
  if (!hasKvConfig()) {
    if (isProductionEnv()) throw new Error('Storage unavailable');
    const { next, result } = change(LOCAL_DEV_STORE[key] || []);
    if (next) LOCAL_DEV_STORE[key] = next;
    return result;
  }
  const script = `
    if (redis.call('GET', KEYS[1]) or '') ~= ARGV[1] then return 0 end
    local last = #KEYS
    if ARGV[3] then
      if (redis.call('GET',KEYS[last]) or '[]') ~= ARGV[3] then return -1 end
      last = last - 1
    end
    redis.call('SET', KEYS[1], ARGV[2])
    for i=2,last do redis.call('DEL', KEYS[i]) end
    return 1
  `;
  for (let attempt = 0; attempt < 12; attempt++) {
    const raw = (await kvRequest('/get/' + encodeURIComponent(key))).result;
    const rows = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(rows)) throw new Error('Invalid collection');
    const { next, result } = change(rows);
    if (!next) return result;
    const response = await kvRequest('/', {
      method: 'POST',
      body: JSON.stringify(['EVAL', script, 1 + removeKeys.length + (expectedSubmissions ? 1 : 0), key, ...removeKeys,
        ...(expectedSubmissions ? [KV_SUBMISSIONS_KEY] : []), raw ?? '', JSON.stringify(next),
        ...(expectedSubmissions ? [JSON.stringify(expectedSubmissions)] : [])]),
    });
    if (response.result === 1) return result;
    if (response.result !== 0) throw new Error('Unexpected write response');
    await new Promise(resolve => setTimeout(resolve, crypto.randomInt(5, 55)));
  }
  throw new Error('Concurrent writes. Please retry.');
}

export async function patchKvItem(
  kvKey: string,
  idField: string,
  idValue: string,
  patch: Record<string, any>
): Promise<any | null> {
  if (!hasKvConfig()) {
    if (!isProductionEnv()) {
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
  return mutateCollection(kvKey, rows => {
    const index = rows.findIndex(row => row[idField] === idValue);
    if (index < 0) return { result: null };
    rows[index] = { ...rows[index], ...patch };
    return { next: rows, result: rows[index] };
  });
}

export async function appendKvAuditEntry(
  entry: any,
  maxEntries = 100,
  kvKey = KV_AUDIT_KEY
): Promise<any[]> {
  if (!hasKvConfig()) {
    if (!isProductionEnv()) {
      const current = LOCAL_DEV_STORE[kvKey] || [];
      const next = [entry, ...current].slice(0, maxEntries);
      LOCAL_DEV_STORE[kvKey] = next;
      return next;
    }
    return [];
  }
  return mutateCollection(kvKey, rows => {
    const next = [entry, ...rows].slice(0, maxEntries);
    return { next, result: next };
  });
}

const LOCAL_OBJECT_STORE = new Map<string, any>();

export async function getKvObject(kvKey: string): Promise<any | null> {
  if (!hasKvConfig()) {
    return !isProductionEnv() ? (LOCAL_OBJECT_STORE.get(kvKey) ?? null) : null;
  }
  const data = await kvRequest(`/get/${encodeURIComponent(kvKey)}`);
  if (!data?.result) return null;
  return typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
}

export async function setKvObject(kvKey: string, value: any): Promise<void> {
  if (!hasKvConfig()) {
    if (!isProductionEnv()) {
      LOCAL_OBJECT_STORE.set(kvKey, value);
    }
    return;
  }
  await kvRequest(`/set/${encodeURIComponent(kvKey)}`, {
    method: 'POST',
    body: JSON.stringify(value),
  });
}

export async function deleteKvItem(
  kvKey: string,
  idField: string,
  idValue: string
): Promise<boolean> {
  if (!hasKvConfig()) {
    if (!isProductionEnv()) {
      const existing = LOCAL_DEV_STORE[kvKey] || [];
      const next = existing.filter((item) => item[idField] !== idValue);
      LOCAL_DEV_STORE[kvKey] = next;
      return next.length < existing.length;
    }
    return false;
  }
  const attachments = kvKey === KV_DELEGATES_KEY
    ? ['etims2027:payment_proof:' + idValue, 'etims2027:delegate_photo:' + idValue]
    : kvKey === KV_SUBMISSIONS_KEY ? ['etims2027:file:' + idValue] : [];
  return mutateCollection(kvKey, rows => {
    const next = rows.filter(row => row[idField] !== idValue);
    return next.length === rows.length ? { result: false } : { next, result: true };
  }, attachments);
}

export async function deleteKvKey(kvKey: string): Promise<void> {
  if (!hasKvConfig()) return;
  await kvRequest(`/del/${encodeURIComponent(kvKey)}`, { method: 'POST' }).catch(() => {});
}
