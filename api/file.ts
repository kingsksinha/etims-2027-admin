import { getActiveSession, getKvObject, setAdminCors } from './_utils.js';
import { r2Get } from './_r2.js';

const SAFE_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

export default async function handler(req: any, res: any) {
  setAdminCors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  const session = await getActiveSession(req);
  if (!session) {
    return res.status(401).json({ success: false, message: 'Unauthorized Secretariat access.' });
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method Not Allowed' });
  }

  const url = new URL(req.url || '/', 'http://localhost');
  const trackingId = String(req.query?.trackingId || url.searchParams.get('trackingId') || '').trim();
  const delegateId = String(req.query?.delegateId || url.searchParams.get('delegateId') || '').trim();
  const delegatePhotoId = String(req.query?.delegatePhotoId || url.searchParams.get('delegatePhotoId') || '').trim();
  const download = (req.query?.download || url.searchParams.get('download')) === '1';

  const validId = /^[A-Za-z0-9_-]{3,40}$/;
  if (!trackingId && !delegateId && !delegatePhotoId) {
    return res.status(400).json({ success: false, message: 'trackingId, delegateId, or delegatePhotoId is required.' });
  }
  if (
    (trackingId && !validId.test(trackingId)) ||
    (delegateId && !validId.test(delegateId)) ||
    (delegatePhotoId && !validId.test(delegatePhotoId))
  ) {
    return res.status(400).json({ success: false, message: 'Invalid ID format.' });
  }

  try {
    if (delegatePhotoId) {
      const canAccessDelegates =
        session.isSuperAdmin ||
        (Array.isArray(session.permissions)
          ? session.permissions.includes('delegates')
          : session.role !== 'reviewer');
      if (!canAccessDelegates) {
        return res.status(403).json({ success: false, message: 'Forbidden: Finance access required.' });
      }
      const photoObj = await getKvObject(`etims2027:delegate_photo:${delegatePhotoId}`);
      if (photoObj?.storage === 'r2' && typeof photoObj.r2Key === 'string') {
        const r2Obj = await r2Get(photoObj.r2Key);
        if (!r2Obj) {
          return res.status(404).json({ success: false, message: 'No delegate photo stored.' });
        }
        const mime = SAFE_MIME_TYPES.has(photoObj.fileMimeType) ? photoObj.fileMimeType : r2Obj.contentType;
        res.setHeader('Content-Type', mime);
        res.setHeader('Content-Length', String(r2Obj.buffer.length));
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.status(200).end(r2Obj.buffer);
      }
      const dataUrl = String(photoObj?.photoDataUrl || '');
      const m = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
      if (!m) {
        return res.status(404).json({ success: false, message: 'No delegate photo stored.' });
      }
      const buf = Buffer.from(m[2], 'base64');
      res.setHeader('Content-Type', m[1]);
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.status(200).end(buf);
    }

    if (delegateId) {
      const canAccessDelegates =
        session.isSuperAdmin ||
        (Array.isArray(session.permissions)
          ? session.permissions.includes('delegates')
          : session.role !== 'reviewer');
      if (!canAccessDelegates) {
        return res.status(403).json({ success: false, message: 'Forbidden: Finance access required.' });
      }
      const proofObj = await getKvObject(`etims2027:payment_proof:${delegateId}`);
      if (!proofObj) {
        return res.status(404).json({ success: false, message: 'No payment proof stored for this delegate.' });
      }
      const mime = SAFE_MIME_TYPES.has(proofObj.fileMimeType) ? proofObj.fileMimeType : 'image/png';
      const safeName = String(proofObj.fileName || `${delegateId}-proof`).replace(/[^a-zA-Z0-9._-]/g, '_');
      let buf: Buffer | null = null;
      if (proofObj.storage === 'r2' && typeof proofObj.r2Key === 'string') {
        buf = (await r2Get(proofObj.r2Key))?.buffer || null;
      } else if (typeof proofObj.fileData === 'string') {
        buf = Buffer.from(proofObj.fileData, 'base64');
      }
      if (!buf) {
        return res.status(404).json({ success: false, message: 'No payment proof stored for this delegate.' });
      }
      res.setHeader('Content-Type', mime);
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${safeName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.status(200).end(buf);
    }

    const canAccessSubmissions =
      session.isSuperAdmin ||
      (Array.isArray(session.permissions) ? session.permissions.includes('submissions') : true);
    if (!canAccessSubmissions) {
      return res.status(403).json({ success: false, message: 'Forbidden: Submissions access required.' });
    }

    const fileObj = await getKvObject(`etims2027:file:${trackingId}`);
    if (!fileObj) {
      return res.status(404).json({ success: false, message: 'No uploaded file stored for this manuscript.' });
    }

    const mime = SAFE_MIME_TYPES.has(fileObj.fileMimeType)
      ? fileObj.fileMimeType
      : 'application/pdf';
    const safeName = String(fileObj.fileName || `${trackingId}.pdf`).replace(/[^a-zA-Z0-9._-]/g, '_');
    let buf: Buffer | null = null;
    if (fileObj.storage === 'r2' && typeof fileObj.r2Key === 'string') {
      buf = (await r2Get(fileObj.r2Key))?.buffer || null;
    } else if (typeof fileObj.fileData === 'string') {
      buf = Buffer.from(fileObj.fileData, 'base64');
    }
    if (!buf) {
      return res.status(404).json({ success: false, message: 'No uploaded file stored for this manuscript.' });
    }

    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).end(buf);
  } catch (err) {
    console.error('[admin/file error]', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve manuscript file.' });
  }
}
