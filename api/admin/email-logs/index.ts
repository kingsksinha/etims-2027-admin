import { getEmailLogs } from '../../_emailLogs.js';
import { hasEmailLogAccess } from '../../_emailRetry.js';
import { getActiveSession, hasKvConfig, setAdminCors } from '../../_utils.js';

export default async function handler(req: any, res: any) {
  setAdminCors(req, res);
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  const session = await getActiveSession(req);
  if (!session) {
    res.status(401).json({ success: false, message: 'Unauthorized Secretariat access.' });
    return;
  }
  if (!hasEmailLogAccess(session)) {
    res.status(403).json({ success: false, message: 'Forbidden: Audit or Finance access required.' });
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ success: false, message: 'Method Not Allowed' });
    return;
  }

  try {
    const logs = await getEmailLogs(500);
    const counts = {
      total: logs.length,
      sent: logs.filter((l) => l.status === 'sent').length,
      failed: logs.filter((l) => l.status === 'failed').length,
      bounced: logs.filter((l) => l.status === 'bounced').length,
    };
    res.status(200).json({
      success: true,
      cloudSynced: hasKvConfig(),
      logs,
      counts,
    });
  } catch (err) {
    console.error('[admin/email-logs GET error]', err);
    res.status(500).json({ success: false, message: 'Failed to load email logs.' });
  }
}
