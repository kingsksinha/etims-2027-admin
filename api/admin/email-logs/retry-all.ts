import { getEmailLogs } from '../../_emailLogs.js';
import { hasEmailLogAccess, retryEmailLogEntry } from '../../_emailRetry.js';
import { getActiveSession, setAdminCors } from '../../_utils.js';

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

  if (req.method !== 'POST') {
    res.status(405).json({ success: false, message: 'Method Not Allowed' });
    return;
  }

  try {
    const logs = await getEmailLogs(500);
    const failedLogs = logs.filter((l) => l.status === 'failed');
    let attempted = 0;
    let succeeded = 0;
    let stillFailed = 0;

    for (const log of failedLogs) {
      attempted += 1;
      const result = await retryEmailLogEntry(log, session, req);
      if (result.ok) succeeded += 1;
      else stillFailed += 1;
      if (attempted < failedLogs.length) {
        await delay(250);
      }
    }

    res.status(200).json({
      success: true,
      attempted,
      succeeded,
      stillFailed,
    });
  } catch (err) {
    console.error('[admin/email-logs/retry-all error]', err);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
