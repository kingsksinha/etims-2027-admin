import crypto from 'node:crypto';
import {
  KV_SITE_CONFIG_KEY,
  appendKvAuditEntry,
  deleteKvKey,
  getClientIp,
  getKvObject,
  getActiveSession,
  hasKvConfig,
  setAdminCors,
  setKvObject,
} from './_utils.js';

export default async function handler(req: any, res: any) {
  setAdminCors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  const session = await getActiveSession(req);
  if (!session) {
    return res.status(401).json({ success: false, message: 'Unauthorized' });
  }
  const hasCmsAccess =
    session.isSuperAdmin ||
    (Array.isArray(session.permissions) ? session.permissions.includes('cms') : session.role === 'admin');
  if (!hasCmsAccess) {
    return res.status(403).json({ success: false, message: 'Forbidden: Website CMS access required.' });
  }

  try {
    if (req.method === 'GET') {
      const config = await getKvObject(KV_SITE_CONFIG_KEY);
      return res.status(200).json({
        success: true,
        cloudSynced: hasKvConfig(),
        config,
      });
    }

    if (req.method === 'PUT' || req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      const config = body?.config && typeof body.config === 'object' ? body.config : body;
      if (!config || typeof config !== 'object' || Array.isArray(config)) {
        return res.status(400).json({ success: false, message: 'Invalid site configuration payload.' });
      }

      const serialized = JSON.stringify(config);
      if (serialized.length > 64_000) {
        return res.status(413).json({ success: false, message: 'Site configuration exceeds 64 KB limit.' });
      }

      const stamped = {
        ...config,
        updatedAt: new Date().toISOString(),
        updatedBy: session.email,
      };

      await setKvObject(KV_SITE_CONFIG_KEY, stamped);
      await appendKvAuditEntry({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        actor: session.email,
        ip: getClientIp(req),
        action: 'SITE_CONFIG_UPDATED',
        targetId: 'CMS',
        detail: 'Published live website content updates',
      });

      return res.status(200).json({
        success: true,
        cloudSynced: hasKvConfig(),
        config: stamped,
      });
    }

    if (req.method === 'DELETE') {
      await deleteKvKey(KV_SITE_CONFIG_KEY);
      await appendKvAuditEntry({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        actor: session.email,
        ip: getClientIp(req),
        action: 'SITE_CONFIG_RESET',
        targetId: 'CMS',
        detail: 'Reset website content to default brochure values',
      });
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ success: false, message: 'Method not allowed' });
  } catch (err: any) {
    console.error('[admin/site-config error]', err?.message || err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}
