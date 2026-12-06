import { sendDelegateReceiptEmail } from './_delegateMail.js';
import {
  deleteKvItem,
  deleteKvKey,
  getKvObject,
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
      const enriched = delegates.map((d: any) => {
        const inline = String(d?.photoDataUrl || '').trim();
        const unsupported = Boolean(d?.photoUnsupported) || /^data:image\/webp/i.test(inline);
        return unsupported ? { ...d, photoUnsupported: true } : d;
      });
      res.status(200).json({ success: true, cloudSynced: hasKvConfig(), delegates: enriched });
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
      let receiptEmailSent = false;
      if (updated && utrVerified === true) {
        const emailRes = await sendDelegateReceiptEmail(updated);
        receiptEmailSent = emailRes.ok;
      }
      res.status(200).json({
        success: true,
        cloudSynced: hasKvConfig(),
        delegate: updated,
        receiptEmailSent,
      });
      return;
    }

    if (req.method === 'POST') {
      const { action, delegateId } = req.body || {};
      if (action === 'audit_photos') {
        const allDelegates = await listKvArray(KV_DELEGATES_KEY);
        const flaggedIds: string[] = [];
        let scannedCount = 0;
        for (const d of allDelegates) {
          if (!d?.hasPhoto && !d?.photoDataUrl) continue;
          scannedCount += 1;
          const id = String(d.delegateId || '').trim();
          const photoDoc = await getKvObject(`etims2027:delegate_photo:${id}`).catch(() => null);
          const photoUrl = String(d.photoDataUrl || photoDoc?.photoDataUrl || '').trim();
          const isValid = /^data:image\/(jpeg|jpg|png);base64,[A-Za-z0-9+/=\s]+$/i.test(photoUrl);
          if (!isValid) {
            flaggedIds.push(id);
            await patchKvItem(KV_DELEGATES_KEY, 'delegateId', id, { photoUnsupported: true });
          } else if (d.photoUnsupported) {
            await patchKvItem(KV_DELEGATES_KEY, 'delegateId', id, { photoUnsupported: false });
          }
        }
        res.status(200).json({
          success: true,
          scannedCount,
          flaggedCount: flaggedIds.length,
          flaggedIds,
        });
        return;
      }

      if (action !== 'email_pass' || !delegateId || typeof delegateId !== 'string') {
        res.status(400).json({ success: false, message: 'Valid action (email_pass) and delegateId are required.' });
        return;
      }
      const allDelegates = await listKvArray(KV_DELEGATES_KEY);
      const target = allDelegates.find(
        (d: any) => String(d?.delegateId || '').trim() === delegateId.trim()
      );
      if (!target) {
        res.status(404).json({ success: false, message: 'Delegate not found.' });
        return;
      }
      const emailRes = await sendDelegateReceiptEmail(target);
      res.status(emailRes.ok ? 200 : 502).json({
        success: emailRes.ok,
        message: emailRes.ok
          ? `Official pass & receipt emailed to ${target.email}`
          : emailRes.error || 'Email delivery failed. Check BREVO_API_KEY / sender configuration.',
      });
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
      await deleteKvKey(`etims2027:delegate_photo:${delegateId}`);
      res.status(200).json({ success: true, cloudSynced: hasKvConfig(), deleted });
      return;
    }

    res.status(405).json({ success: false, message: 'Method Not Allowed' });
  } catch (err) {
    console.error('[admin api/delegates error]', err);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
