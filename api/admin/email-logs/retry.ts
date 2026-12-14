import { getEmailLogs } from '../../_emailLogs.js';
import { hasEmailLogAccess, retryEmailLogEntry } from '../../_emailRetry.js';
import { getActiveSession, setAdminCors } from '../../_utils.js';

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
    const { logId, updatedEmail } = req.body || {};
    if (!logId || typeof logId !== 'string') {
      res.status(400).json({ success: false, message: 'logId is required.' });
      return;
    }
    if (
      updatedEmail !== undefined &&
      (typeof updatedEmail !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(updatedEmail.trim()))
    ) {
      res.status(400).json({ success: false, message: 'Please provide a valid updatedEmail address.' });
      return;
    }

    const logs = await getEmailLogs(500);
    const target = logs.find((l) => l.id === logId.trim());
    if (!target) {
      res.status(404).json({ success: false, message: 'Email log entry not found.' });
      return;
    }

    const result = await retryEmailLogEntry(target, session, req, updatedEmail);
    res.status(result.ok ? 200 : 502).json({
      success: result.ok,
      log: result.log,
      message: result.ok
        ? `Email resent to ${result.log?.to || target.to}`
        : result.error || 'Retry failed.',
    });
  } catch (err) {
    console.error('[admin/email-logs/retry error]', err);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
