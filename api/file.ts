import { getKvObject, getSession, setAdminCors } from './_utils.js';

const SAFE_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export default async function handler(req: any, res: any) {
  setAdminCors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  const session = getSession(req);
  if (!session) {
    return res.status(401).json({ success: false, message: 'Unauthorized Secretariat access.' });
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method Not Allowed' });
  }

  const url = new URL(req.url || '/', 'http://localhost');
  const trackingId = String(req.query?.trackingId || url.searchParams.get('trackingId') || '').trim();
  const download = (req.query?.download || url.searchParams.get('download')) === '1';

  if (!trackingId) {
    return res.status(400).json({ success: false, message: 'trackingId is required.' });
  }

  try {
    const fileObj = await getKvObject(`etims2027:file:${trackingId}`);
    if (!fileObj || typeof fileObj.fileData !== 'string') {
      return res.status(404).json({ success: false, message: 'No uploaded file stored for this manuscript.' });
    }

    const mime = SAFE_MIME_TYPES.has(fileObj.fileMimeType)
      ? fileObj.fileMimeType
      : 'application/pdf';
    const safeName = String(fileObj.fileName || `${trackingId}.pdf`).replace(/[^a-zA-Z0-9._-]/g, '_');
    const buf = Buffer.from(fileObj.fileData, 'base64');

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
