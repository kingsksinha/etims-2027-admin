import crypto from 'node:crypto';
import {
  COOKIE_NAME,
  KV_FACULTY_KEY,
  checkLoginRateLimit,
  clearFailedLogins,
  getActiveSession,
  getClientIp,
  getSession,
  isProductionEnv,
  listKvArray,
  patchKvItem,
  recordFailedLogin,
  revokeJwt,
  setAdminCors,
  signJwt,
  verifyPasswordHash,
} from './_utils.js';

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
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
    const session = await getActiveSession(req);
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

    let matchedFaculty: any = null;
    if (!isAdminMatch && !isReviewerMatch && normalizedInputEmail && typeof password === 'string') {
      const facultyList = await listKvArray(KV_FACULTY_KEY);
      const found = facultyList.find(
        (f: any) => typeof f?.email === 'string' && f.email.toLowerCase() === normalizedInputEmail
      );
      if (found && found.active !== false && typeof found.passwordHash === 'string' && verifyPasswordHash(password, found.passwordHash)) {
        matchedFaculty = found;
      }
    }

    if (!isAdminMatch && !isReviewerMatch && !matchedFaculty) {
      const reason = !expectedAdminEmail
        ? 'missing_ADMIN_EMAIL'
        : normalizedInputEmail === expectedReviewerEmail
        ? 'reviewer_credentials_mismatch'
        : normalizedInputEmail !== expectedAdminEmail
        ? 'email_or_faculty_mismatch'
        : !process.env.ADMIN_PASSWORD?.trim() && !process.env.ADMIN_PASSWORD_SHA256?.trim() && isProd
        ? 'missing_ADMIN_PASSWORD'
        : 'password_mismatch';
      console.warn('[admin/auth 401]', { reason });
      await recordFailedLogin(ip);
      res.status(401).json({ success: false, message: 'Invalid Secretariat credentials.' });
      return;
    }

    await clearFailedLogins(ip);

    let matchedRole = 'admin';
    let matchedEmail = expectedAdminEmail;
    let isSuperAdmin = false;
    let permissions: string[] = [];
    let displayName: string | undefined;

    if (isAdminMatch) {
      matchedRole = 'admin';
      matchedEmail = expectedAdminEmail;
      isSuperAdmin = true;
      permissions = ['overview', 'delegates', 'submissions', 'checkin', 'cms', 'audit', 'faculty'];
      displayName = 'Super Admin';
    } else if (isReviewerMatch) {
      matchedRole = 'reviewer';
      matchedEmail = expectedReviewerEmail;
      isSuperAdmin = false;
      permissions = ['overview', 'submissions', 'audit'];
      displayName = 'TPC Reviewer';
    } else if (matchedFaculty) {
      const perms = Array.isArray(matchedFaculty.permissions) ? matchedFaculty.permissions : ['overview'];
      permissions = perms.filter((p: string) => p !== 'faculty');
      const hasAdminCap =
        permissions.includes('delegates') ||
        permissions.includes('checkin') ||
        permissions.includes('cms');
      matchedRole = hasAdminCap ? 'admin' : 'reviewer';
      matchedEmail = matchedFaculty.email;
      isSuperAdmin = false;
      displayName = matchedFaculty.name;

      await patchKvItem(KV_FACULTY_KEY, 'id', matchedFaculty.id, {
        lastLoginAt: new Date().toISOString(),
        lastLoginIp: ip,
      }).catch(() => {});
    }

    const sessionUser = {
      email: matchedEmail,
      role: matchedRole,
      name: displayName,
      isSuperAdmin,
      permissions,
    };
    const token = signJwt(sessionUser);
    res.setHeader(
      'Set-Cookie',
      `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Strict${isProd ? '; Secure' : ''}`
    );
    res.status(200).json({
      success: true,
      user: sessionUser,
    });
    return;
  }

  if (req.method === 'DELETE') {
    const session = getSession(req);
    if (session) await revokeJwt(session);
    res.setHeader(
      'Set-Cookie',
      `${COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict${isProd ? '; Secure' : ''}`
    );
    res.status(200).json({ success: true });
    return;
  }

  res.status(405).json({ success: false, message: 'Method Not Allowed' });
}
