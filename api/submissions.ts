import {
  deleteKvItem,
  deleteKvKey,
  getSession,
  hasKvConfig,
  KV_SUBMISSIONS_KEY,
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
  const canAccessSubmissions =
    session.isSuperAdmin ||
    (Array.isArray(session.permissions) ? session.permissions.includes('submissions') : true);
  if (!canAccessSubmissions) {
    res.status(403).json({ success: false, message: 'Forbidden: Manuscript review access required.' });
    return;
  }

  try {
    if (req.method === 'GET') {
      const submissions = await listKvArray(KV_SUBMISSIONS_KEY);
      res.status(200).json({ success: true, cloudSynced: hasKvConfig(), submissions });
      return;
    }

    if (req.method === 'PATCH') {
      const { trackingId, reviewStatus } = req.body || {};
      if (!trackingId || !['Submitted', 'Plagiarism Check', 'Under Review', 'Accepted'].includes(reviewStatus)) {
        res.status(400).json({ success: false, message: 'Valid trackingId and reviewStatus required.' });
        return;
      }

      const updated = await patchKvItem(
        KV_SUBMISSIONS_KEY,
        'trackingId',
        String(trackingId).trim(),
        { reviewStatus }
      );
      res.status(200).json({ success: true, cloudSynced: hasKvConfig(), submission: updated });
      return;
    }

    if (req.method === 'DELETE') {
      const trackingId = String(req.body?.trackingId || req.query?.trackingId || '').trim();
      if (!trackingId) {
        res.status(400).json({ success: false, message: 'trackingId is required.' });
        return;
      }
      const deleted = await deleteKvItem(KV_SUBMISSIONS_KEY, 'trackingId', trackingId);
      await deleteKvKey(`etims2027:file:${trackingId}`);
      res.status(200).json({ success: true, cloudSynced: hasKvConfig(), deleted });
      return;
    }

    res.status(405).json({ success: false, message: 'Method Not Allowed' });
  } catch (err) {
    console.error('[admin api/submissions error]', err);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
