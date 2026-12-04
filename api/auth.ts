import crypto from 'node:crypto';
import {
  COOKIE_NAME,
  checkLoginRateLimit,
  clearFailedLogins,
  getSession,
  isProductionEnv,
  recordFailedLogin,
  setAdminCors,
  signJwt,
} from './_utils.js';

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

function getClientIp(req: any): string {
  const fwd = req.headers?.['x-forwarded-for'];
  const first = Array.isArray(fwd) ? fwd[0] : typeof fwd === 'string' ? fwd.split(',')[0] : '';
  return (first || req.socket?.remoteAddress || 'unknown').trim();
}

function verifyAdminPassword(input: string): boolean {
  const sha256Hash = process.env.ADMIN_PASSWORD_SHA256?.trim();
  if (sha256Hash) {
    const digest = crypto.createHash('sha256').update(input).digest('hex');
    return safeCompare(digest, sha256Hash);
  }
  const expected = process.env.ADMIN_PASSWORD?.trim();
  if (expected) return safeCompare(input, expected);
  if (isProductionEnv()) return false;
  return safeCompare(input, 'ETIMS@2027');
}

function verifyReviewerPassword(input: string): boolean {
  const expected = process.env.REVIEWER_PASSWORD?.trim();
  if (expected) return safeCompare(input, expected);
  if (isProductionEnv()) return false;
  return safeCompare(input, 'ETIMS@REVIEW2027');
}

export default async function handler(req: any, res: any) {
  setAdminCors(req, res);

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method === 'GET') {
    const session = getSession(req);
    if (!session) {
      res.status(401).json({ authenticated: false, message: 'Not authenticated' });
      return;
    }
    res.status(200).json({ authenticated: true, user: session });
    return;
  }

  const isProd = isProductionEnv();

  if (req.method === 'POST') {
    const ip = getClientIp(req);
    const rate = await checkLoginRateLimit(ip);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec || 900));
      res.status(429).json({
        success: false,
        message: 'Too many failed login attempts. Please try again in 15 minutes.',
      });
      return;
    }

    let rawBody: any = {};
    try {
      rawBody = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    } catch {
      rawBody = {};
    }
    const { email, password } = rawBody;
    const normalizedInputEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    const configuredAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const expectedAdminEmail = configuredAdminEmail || (isProd ? '' : 'admin@nsiterp.in');

    const configuredReviewerEmail = process.env.REVIEWER_EMAIL?.trim().toLowerCase();
    const expectedReviewerEmail = configuredReviewerEmail || (isProd ? '' : 'reviewer@nsiterp.in');

    const isAdminMatch =
      Boolean(expectedAdminEmail) &&
      Boolean(normalizedInputEmail) &&
      safeCompare(normalizedInputEmail, expectedAdminEmail) &&
      typeof password === 'string' &&
      verifyAdminPassword(password);

    const isReviewerMatch =
      !isAdminMatch &&
      Boolean(expectedReviewerEmail) &&
      Boolean(normalizedInputEmail) &&
      safeCompare(normalizedInputEmail, expectedReviewerEmail) &&
      typeof password === 'string' &&
      verifyReviewerPassword(password);

    if (!isAdminMatch && !isReviewerMatch) {
      const reason = !expectedAdminEmail
        ? 'missing_ADMIN_EMAIL'
        : normalizedInputEmail === expectedReviewerEmail
        ? 'reviewer_credentials_mismatch'
        : normalizedInputEmail !== expectedAdminEmail
        ? 'email_mismatch'
        : !process.env.ADMIN_PASSWORD?.trim() && !process.env.ADMIN_PASSWORD_SHA256?.trim() && isProd
        ? 'missing_ADMIN_PASSWORD'
        : 'password_mismatch';
      console.warn('[admin/auth 401]', { reason });
      await recordFailedLogin(ip);
      res.status(401).json({ success: false, message: 'Invalid Secretariat credentials.' });
      return;
    }

    await clearFailedLogins(ip);
    const matchedRole = isReviewerMatch ? 'reviewer' : 'admin';
    const matchedEmail = isReviewerMatch ? expectedReviewerEmail : expectedAdminEmail;
    const token = signJwt({ email: matchedEmail, role: matchedRole });
    res.setHeader(
      'Set-Cookie',
      `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=28800; SameSite=Strict${isProd ? '; Secure' : ''}`
    );
    res.status(200).json({
      success: true,
      user: { email: matchedEmail, role: matchedRole },
    });
    return;
  }

  if (req.method === 'DELETE') {
    res.setHeader(
      'Set-Cookie',
      `${COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict${isProd ? '; Secure' : ''}`
    );
    res.status(200).json({ success: true });
    return;
  }

  res.status(405).json({ success: false, message: 'Method Not Allowed' });
}
