import {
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

  try {
    if (req.method === 'GET') {
      const submissions = await listKvArray(KV_SUBMISSIONS_KEY);
      res.status(200).json({ success: true, cloudSynced: hasKvConfig(), submissions });
      return;
    }

    if (req.method === 'PATCH') {
      const { trackingId, reviewStatus } = req.body || {};
      if (!trackingId || !['Submitted', 'Under Review', 'Accepted'].includes(reviewStatus)) {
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

    res.status(405).json({ success: false, message: 'Method Not Allowed' });
  } catch (err) {
    console.error('[admin api/submissions error]', err);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
