import {
  deleteKvItem,
  deleteKvKey,
  getSession,
  hasKvConfig,
  KV_DELEGATES_KEY,
  listKvArray,
  patchKvItem,
  setAdminCors,
} from './_utils.js';

export default async function handler(req: any, res: any) {
  setAdminCors(req, res);

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  const session = getSession(req);
  if (!session) {
    res.status(401).json({ success: false, message: 'Unauthorized Secretariat access.' });
    return;
  }
  const canAccessDelegates =
    session.isSuperAdmin ||
    (Array.isArray(session.permissions)
      ? session.permissions.includes('delegates') || session.permissions.includes('checkin')
      : session.role !== 'reviewer');
  if (!canAccessDelegates) {
    res.status(403).json({ success: false, message: 'Forbidden: Secretariat Finance access required.' });
    return;
  }

  try {
    if (req.method === 'GET') {
      const delegates = await listKvArray(KV_DELEGATES_KEY);
      res.status(200).json({ success: true, cloudSynced: hasKvConfig(), delegates });
      return;
    }

    if (req.method === 'PATCH') {
      const { delegateId, utrVerified, utrVerifiedAt, checkedInDay1, checkedInDay2, checkedInAt } =
        req.body || {};
      if (!delegateId || typeof delegateId !== 'string') {
        res.status(400).json({ success: false, message: 'delegateId is required.' });
        return;
      }

      const patch: Record<string, any> = {};
      if (typeof utrVerified === 'boolean') {
        patch.utrVerified = utrVerified;
        patch.utrVerifiedAt = utrVerifiedAt ? String(utrVerifiedAt) : undefined;
      }
      if (typeof checkedInDay1 === 'boolean') {
        patch.checkedInDay1 = checkedInDay1;
      }
      if (typeof checkedInDay2 === 'boolean') {
        patch.checkedInDay2 = checkedInDay2;
      }
      if (checkedInAt) {
        patch.checkedInAt = String(checkedInAt);
      }

      const updated = await patchKvItem(KV_DELEGATES_KEY, 'delegateId', delegateId.trim(), patch);
      res.status(200).json({ success: true, cloudSynced: hasKvConfig(), delegate: updated });
      return;
    }

    if (req.method === 'DELETE') {
      const delegateId = String(req.body?.delegateId || req.query?.delegateId || '').trim();
      if (!delegateId) {
        res.status(400).json({ success: false, message: 'delegateId is required.' });
        return;
      }
      const deleted = await deleteKvItem(KV_DELEGATES_KEY, 'delegateId', delegateId);
      await deleteKvKey(`etims2027:payment_proof:${delegateId}`);
      res.status(200).json({ success: true, cloudSynced: hasKvConfig(), deleted });
      return;
    }

    res.status(405).json({ success: false, message: 'Method Not Allowed' });
  } catch (err) {
    console.error('[admin api/delegates error]', err);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
