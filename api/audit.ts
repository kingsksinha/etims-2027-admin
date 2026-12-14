import crypto from 'node:crypto';
import {
  KV_AUDIT_KEY,
  KV_REVIEWER_AUDIT_KEY,
  appendKvAuditEntry,
  getClientIp,
  getActiveSession,
  hasKvConfig,
  listKvArray,
  setAdminCors,
} from './_utils.js';

export default async function handler(req: any, res: any) {
  setAdminCors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  const session = await getActiveSession(req);
  if (!session) {
    return res.status(401).json({ success: false, message: 'Unauthorized' });
  }

  const auditKey = session.role === 'reviewer' ? KV_REVIEWER_AUDIT_KEY : KV_AUDIT_KEY;
  const canSeeAllAudit =
    Boolean(session.isSuperAdmin) ||
    session.email?.toLowerCase() === 'admin@nsiterp.in' ||
    session.role === 'admin' ||
    (Array.isArray(session.permissions) && session.permissions.includes('audit'));
  const scopeEntries = (list: any[]) =>
    canSeeAllAudit
      ? list
      : list.filter(
          (e) => String(e?.actor || '').trim().toLowerCase() === session.email.trim().toLowerCase()
        );

  try {
    if (req.method === 'GET') {
      const entries = scopeEntries(await listKvArray(auditKey));
      return res.status(200).json({
        success: true,
        cloudSynced: hasKvConfig(),
        entries,
      });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      const action = String(body.action || '').trim();
      if (!action) {
        return res.status(400).json({ success: false, message: 'action is required' });
      }

      const entry = {
        id: typeof body.id === 'string' && body.id ? body.id.slice(0, 64) : crypto.randomUUID(),
        timestamp:
          typeof body.timestamp === 'string' && body.timestamp
            ? body.timestamp.slice(0, 64)
            : new Date().toISOString(),
        actor: session.email,
        ip: getClientIp(req),
        action: action.slice(0, 120),
        targetId: String(body.targetId || 'SYSTEM').slice(0, 80),
        detail: String(body.detail || '').slice(0, 240),
      };

      const entries = scopeEntries(await appendKvAuditEntry(entry, 100, auditKey));
      return res.status(200).json({ success: true, entry, entries });
    }

    return res.status(405).json({ success: false, message: 'Method not allowed' });
  } catch (err: any) {
    console.error('[admin/audit error]', err?.message || err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}
