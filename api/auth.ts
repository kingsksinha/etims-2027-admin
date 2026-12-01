import crypto from 'node:crypto';
import { COOKIE_NAME, getSession, setAdminCors, signJwt } from './_utils.js';

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

function verifyPassword(input: string): boolean {
  const sha256Hash = process.env.ADMIN_PASSWORD_SHA256?.trim();
  if (sha256Hash) {
    const digest = crypto.createHash('sha256').update(input).digest('hex');
    return safeCompare(digest, sha256Hash);
  }
  const expected = process.env.ADMIN_PASSWORD || 'ETIMS@2027';
  return safeCompare(input, expected);
}

export default function handler(req: any, res: any) {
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

  if (req.method === 'POST') {
    const { email, password } = req.body || {};
    const expectedEmail = (process.env.ADMIN_EMAIL || 'admin@nsiterp.in').trim().toLowerCase();

    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !safeCompare(email.trim().toLowerCase(), expectedEmail) ||
      !verifyPassword(password)
    ) {
      res.status(401).json({ success: false, message: 'Invalid Secretariat credentials.' });
      return;
    }

    const token = signJwt({ email: expectedEmail, role: 'Secretariat Convenor' });
    const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
    res.setHeader(
      'Set-Cookie',
      `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=28800; SameSite=Strict${isProd ? '; Secure' : ''}`
    );
    res.status(200).json({
      success: true,
      user: { email: expectedEmail, role: 'Secretariat Convenor' },
    });
    return;
  }

  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=Strict`);
    res.status(200).json({ success: true });
    return;
  }

  res.status(405).json({ success: false, message: 'Method Not Allowed' });
}
