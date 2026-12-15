import { sendPlagiarismResultEmail, sendReviewStageEmail } from './_plagiarismMail.js';
import {
  deleteKvItem,
  getActiveSession,
  hasKvConfig,
  KV_SUBMISSIONS_KEY,
  mutateCollection,
  listKvArray,
  setAdminCors,
} from './_utils.js';

const VALID_STATUSES = ['Submitted', 'Plagiarism Check', 'Under Review', 'Accepted'];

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
      const { trackingId, reviewStatus, similarityScore, autoAdvance } = req.body || {};
      const cleanId = String(trackingId || '').trim();
      if (!cleanId) {
        res.status(400).json({ success: false, message: 'trackingId is required.' });
        return;
      }

      const patch: Record<string, any> = {};
      if (reviewStatus !== undefined) {
        if (!VALID_STATUSES.includes(reviewStatus)) {
          res.status(400).json({ success: false, message: 'Invalid reviewStatus.' });
          return;
        }
        patch.reviewStatus = reviewStatus;
      }

      if (similarityScore !== undefined) {
        if (similarityScore === null) {
          patch.similarityScore = undefined;
          patch.plagiarismCheckedAt = undefined;
        } else {
          const num = Number(similarityScore);
          if (!Number.isFinite(num) || num < 0 || num > 100) {
            res.status(400).json({ success: false, message: 'similarityScore must be between 0 and 100.' });
            return;
          }
          patch.similarityScore = Math.round(num * 10) / 10;
          patch.plagiarismCheckedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
          if (autoAdvance && patch.similarityScore <= 15 && patch.reviewStatus === undefined) {
            patch.reviewStatus = 'Under Review';
          }
        }
      }

      if (Object.keys(patch).length === 0) {
        res.status(400).json({ success: false, message: 'reviewStatus or similarityScore is required.' });
        return;
      }

      // Only send after the successful write. Redis can retry the mutation callback.
      const saved = await mutateCollection<{ updated: any; changed: boolean } | null>(KV_SUBMISSIONS_KEY, rows => {
        const index = rows.findIndex(row => row.trackingId === cleanId);
        if (index < 0) return { result: null };
        const previous = rows[index];
        const changed = patch.reviewStatus !== undefined && (previous.reviewStatus || 'Submitted') !== patch.reviewStatus;
        if (!changed && similarityScore === undefined) return { result: { updated: previous, changed } };
        const updated = { ...previous, ...patch };
        rows[index] = updated;
        return { next: rows, result: { updated, changed } };
      });
      if (!saved) return res.status(404).json({ success: false, message: 'Manuscript not found.' });
      const { updated, changed } = saved;
      let statusEmail: 'sent' | 'failed' | 'unchanged' = 'unchanged';
      let plagiarismEmailSent = false;
      if (updated && typeof patch.similarityScore === 'number') {
        const mailRes = await sendPlagiarismResultEmail(updated, patch.similarityScore).catch(() => ({
          ok: false,
        }));
        plagiarismEmailSent = Boolean(mailRes.ok);
        if (changed) statusEmail = mailRes.ok ? 'sent' : 'failed';
      } else if (changed) {
        const mail = await sendReviewStageEmail(updated).catch(() => ({ ok: false }));
        statusEmail = mail.ok ? 'sent' : 'failed';
      }
      res.status(200).json({
        success: true,
        cloudSynced: hasKvConfig(),
        submission: updated,
        plagiarismEmailSent,
        statusEmail,
      });
      return;
    }

    if (req.method === 'POST') {
      const { action, entries, autoAdvance } = req.body || {};
      if (action !== 'bulk_similarity' || !Array.isArray(entries) || entries.length === 0) {
        res.status(400).json({ success: false, message: 'Valid action (bulk_similarity) and entries are required.' });
        return;
      }

      const scoreMap = new Map<string, number>();
      for (const item of entries) {
        const id = String(item?.trackingId || '').trim().toUpperCase();
        const num = Number(item?.similarityScore);
        if (id && Number.isFinite(num) && num >= 0 && num <= 100) {
          scoreMap.set(id, Math.round(num * 10) / 10);
        }
      }

      if (scoreMap.size === 0) {
        res.status(400).json({ success: false, message: 'No valid Tracking ID + score entries found.' });
        return;
      }

      const checkedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
      const { updatedCount, advancedCount, nextList } = await mutateCollection(KV_SUBMISSIONS_KEY, existing => {
        let updatedCount = 0;
        let advancedCount = 0;

        const nextList = existing.map((sub: any) => {
          const id = String(sub?.trackingId || '').trim().toUpperCase();
          const score = scoreMap.get(id);
          if (score === undefined) return sub;
          updatedCount += 1;
          const curStatus = sub.reviewStatus || 'Submitted';
          const shouldAdvance =
            Boolean(autoAdvance) &&
            score <= 15 &&
            (curStatus === 'Submitted' || curStatus === 'Plagiarism Check');
          if (shouldAdvance) advancedCount += 1;
          return {
            ...sub,
            similarityScore: score,
            plagiarismCheckedAt: checkedAt,
            ...(shouldAdvance ? { reviewStatus: 'Under Review' } : {}),
          };
        });

        return { next: updatedCount ? nextList : undefined, result: { updatedCount, advancedCount, nextList } };
      });

      const updatedSubmissions = nextList.filter((sub: any) =>
        scoreMap.has(String(sub?.trackingId || '').trim().toUpperCase())
      );
      let emailsSent = 0;
      let emailsFailed = 0;
      for (let i = 0; i < updatedSubmissions.length; i += 5) {
        const chunk = updatedSubmissions.slice(i, i + 5);
        const mailResults = await Promise.allSettled(
          chunk.map((sub: any) => sendPlagiarismResultEmail(sub, Number(sub.similarityScore)))
        );
        for (const r of mailResults) {
          if (r.status === 'fulfilled' && r.value.ok) emailsSent += 1;
          else emailsFailed += 1;
        }
      }

      res.status(200).json({
        success: true,
        updatedCount,
        advancedCount,
        emailsSent,
        emailsFailed,
        submissions: nextList,
      });
      return;
    }

    if (req.method === 'DELETE') {
      const trackingId = String(req.body?.trackingId || req.query?.trackingId || '').trim();
      if (!trackingId) {
        res.status(400).json({ success: false, message: 'trackingId is required.' });
        return;
      }
      const deleted = await deleteKvItem(KV_SUBMISSIONS_KEY, 'trackingId', trackingId);
      res.status(200).json({ success: true, cloudSynced: hasKvConfig(), deleted });
      return;
    }

    res.status(405).json({ success: false, message: 'Method Not Allowed' });
  } catch (err) {
    console.error('[admin api/submissions error]', err);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
