import crypto from 'node:crypto';
import {
  KV_FACULTY_KEY,
  appendKvAuditEntry,
  deleteKvItem,
  getActiveSession,
  getClientIp,
  hashPassword,
  hasKvConfig,
  listKvArray,
  patchKvItem,
  revokeUserSessions,
  setAdminCors,
  type FacultyPermission,
} from './_utils.js';

const ALLOWED_PERMISSIONS: FacultyPermission[] = [
  'overview',
  'delegates',
  'submissions',
  'checkin',
  'cms',
  'broadcast',
  'audit',
];

function sanitizePermissions(raw: unknown): FacultyPermission[] {
  if (!Array.isArray(raw)) return ['overview'];
  const filtered = raw.filter(
    (p): p is FacultyPermission => typeof p === 'string' && ALLOWED_PERMISSIONS.includes(p as FacultyPermission)
  );
  if (!filtered.includes('overview')) filtered.unshift('overview');
  return Array.from(new Set(filtered));
}

function sanitizeFacultyOutput(f: any) {
  return {
    id: String(f.id || ''),
    name: String(f.name || ''),
    email: String(f.email || ''),
    designation: String(f.designation || ''),
    permissions: Array.isArray(f.permissions) ? f.permissions : ['overview'],
    active: f.active !== false,
    createdAt: String(f.createdAt || ''),
    createdBy: String(f.createdBy || ''),
    lastLoginAt: f.lastLoginAt ? String(f.lastLoginAt) : undefined,
    lastLoginIp: f.lastLoginIp ? String(f.lastLoginIp) : undefined,
  };
}

async function saveFacultyArray(list: any[]): Promise<void> {
  const baseUrl = process.env.KV_REST_API_URL?.replace(/\/$/, '');
  const token = process.env.KV_REST_API_TOKEN;
  if (!baseUrl || !token) return;

  const res = await fetch(`${baseUrl}/set/${encodeURIComponent(KV_FACULTY_KEY)}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(list),
  });
  if (!res.ok) throw new Error(`KV error ${res.status}`);
}

const LOCAL_FACULTY_FALLBACK: any[] = [];

export default async function handler(req: any, res: any) {
  setAdminCors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  const session = await getActiveSession(req);
  if (!session) {
    return res.status(401).json({ success: false, message: 'Unauthorized' });
  }
  const superAdminEmail = (process.env.ADMIN_EMAIL?.trim() || 'admin@nsiterp.in').toLowerCase();
  const isSuper =
    Boolean(session.isSuperAdmin) || session.email.toLowerCase() === superAdminEmail;
  if (!isSuper) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden: Only Super Admin (admin@nsiterp.in) can manage faculty access.',
    });
  }

  const ip = getClientIp(req);

  try {
    if (req.method === 'GET') {
      const list = hasKvConfig() ? await listKvArray(KV_FACULTY_KEY) : LOCAL_FACULTY_FALLBACK;
      return res.status(200).json({
        success: true,
        cloudSynced: hasKvConfig(),
        faculty: list.map(sanitizeFacultyOutput),
      });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const designation = String(body.designation || '').trim() || 'Faculty Coordinator';
      const password = String(body.password || '');
      const permissions = sanitizePermissions(body.permissions);

      if (!name || !email || !email.includes('@')) {
        return res.status(400).json({ success: false, message: 'Valid name and email are required.' });
      }
      if (password.length < 8) {
        return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
      }

      const superAdminEmail = (process.env.ADMIN_EMAIL?.trim() || 'admin@nsiterp.in').toLowerCase();
      if (email === superAdminEmail || email === 'admin@nsiterp.in') {
        return res.status(409).json({ success: false, message: 'Super Admin account cannot be overwritten.' });
      }

      const existing = hasKvConfig() ? await listKvArray(KV_FACULTY_KEY) : LOCAL_FACULTY_FALLBACK;
      if (existing.some((f: any) => String(f.email || '').toLowerCase() === email)) {
        return res.status(409).json({ success: false, message: 'A faculty account with this email already exists.' });
      }

      const record = {
        id: `FAC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        name: name.slice(0, 100),
        email: email.slice(0, 160),
        designation: designation.slice(0, 120),
        passwordHash: hashPassword(password),
        permissions,
        active: true,
        createdAt: new Date().toISOString(),
        createdBy: session.email,
      };

      const next = [record, ...existing];
      if (hasKvConfig()) {
        await saveFacultyArray(next);
      } else {
        LOCAL_FACULTY_FALLBACK.unshift(record);
      }

      await appendKvAuditEntry({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        actor: session.email,
        ip,
        action: 'FACULTY_ADDED',
        targetId: record.email,
        detail: `Granted [${permissions.join(', ')}]`,
      });

      return res.status(201).json({
        success: true,
        faculty: sanitizeFacultyOutput(record),
      });
    }

    if (req.method === 'PATCH') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      const id = String(body.id || '').trim();
      if (!id) {
        return res.status(400).json({ success: false, message: 'Faculty id is required.' });
      }

      const patch: Record<string, any> = {};
      if (typeof body.name === 'string' && body.name.trim()) patch.name = body.name.trim().slice(0, 100);
      if (typeof body.designation === 'string') patch.designation = body.designation.trim().slice(0, 120);
      if (Array.isArray(body.permissions)) patch.permissions = sanitizePermissions(body.permissions);
      if (typeof body.active === 'boolean') patch.active = body.active;
      if (typeof body.password === 'string' && body.password.length > 0) {
        if (body.password.length < 8) {
          return res.status(400).json({ success: false, message: 'New password must be at least 8 characters.' });
        }
        patch.passwordHash = hashPassword(body.password);
      }

      let updated: any = null;
      if (hasKvConfig()) {
        updated = await patchKvItem(KV_FACULTY_KEY, 'id', id, patch);
      } else {
        const idx = LOCAL_FACULTY_FALLBACK.findIndex((f) => f.id === id);
        if (idx >= 0) {
          LOCAL_FACULTY_FALLBACK[idx] = { ...LOCAL_FACULTY_FALLBACK[idx], ...patch };
          updated = LOCAL_FACULTY_FALLBACK[idx];
        }
      }

      if (!updated) {
        return res.status(404).json({ success: false, message: 'Faculty record not found.' });
      }

      if (patch.active === false || patch.passwordHash || patch.permissions) {
        await revokeUserSessions(updated.email);
      }

      await appendKvAuditEntry({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        actor: session.email,
        ip,
        action: 'FACULTY_UPDATED',
        targetId: updated.email,
        detail: patch.passwordHash
          ? 'Password reset by Super Admin'
          : `Updated access (${updated.active ? 'active' : 'suspended'})`,
      });

      return res.status(200).json({ success: true, faculty: sanitizeFacultyOutput(updated) });
    }

    if (req.method === 'DELETE') {
      const id = String(req.body?.id || req.query?.id || '').trim();
      if (!id) {
        return res.status(400).json({ success: false, message: 'Faculty id is required.' });
      }

      let removed = false;
      let targetEmail = '';
      if (hasKvConfig()) {
        const list = await listKvArray(KV_FACULTY_KEY);
        targetEmail = String(list.find((f: any) => f.id === id)?.email || '');
        removed = await deleteKvItem(KV_FACULTY_KEY, 'id', id);
      } else {
        const idx = LOCAL_FACULTY_FALLBACK.findIndex((f) => f.id === id);
        if (idx >= 0) {
          targetEmail = LOCAL_FACULTY_FALLBACK[idx].email || '';
          LOCAL_FACULTY_FALLBACK.splice(idx, 1);
          removed = true;
        }
      }

      if (!removed) {
        return res.status(404).json({ success: false, message: 'Faculty record not found.' });
      }
      if (targetEmail) {
        await revokeUserSessions(targetEmail);
      }

      await appendKvAuditEntry({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        actor: session.email,
        ip,
        action: 'FACULTY_REMOVED',
        targetId: id,
        detail: 'Revoked faculty portal access',
      });

      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ success: false, message: 'Method not allowed' });
  } catch (err: any) {
    console.error('[admin/faculty error]', err?.message || err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}
