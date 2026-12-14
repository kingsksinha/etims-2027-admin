import { randomBytes } from 'node:crypto';
import { sendCertificateEmail, sendDelegateReceiptEmail } from './_delegateMail.js';
import {
  deleteKvItem,
  getKvObject,
  setKvObject,
  getActiveSession,
  hasKvConfig,
  KV_DELEGATES_KEY,
  KV_SUBMISSIONS_KEY,
  listKvArray,
  patchKvItem,
  mutateCollection,
  setAdminCors,
} from './_utils.js';

const templateKey = 'etims2027:certificate_template:';
async function currentTemplate() {
  return (await getKvObject(templateKey+'active'))?.id || '';
}

function issueParticipation(item:any,by:string,at:string,templateId:string) {
  const id='ET27-'+randomBytes(16).toString('hex').toUpperCase();
  item.certificate={id,...(templateId ? {templateId} : {}),issuedAt:at,fullName:item.fullName,institution:item.institution};
  item.certificateHistory=[...(item.certificateHistory||[]),{id,action:'issue_certificate',by,at}];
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
  const canAccessDelegates =
    session.isSuperAdmin ||
    (Array.isArray(session.permissions)
      ? session.permissions.includes('delegates') || session.permissions.includes('checkin')
      : session.role !== 'reviewer');
  if (!canAccessDelegates) {
    res.status(403).json({ success: false, message: 'Forbidden: Secretariat Finance access required.' });
    return;
  }

  const finance = session.isSuperAdmin || (Array.isArray(session.permissions)
    ? session.permissions.includes('delegates') : session.role !== 'reviewer');
  if (!finance && req.method !== 'GET' && !(req.method === 'PATCH' &&
      req.body?.utrVerified === undefined && !req.body?.rejectReason)) {
    return res.status(403).json({ success: false, message: 'Finance permission required.' });
  }
  try {
    if (req.method === 'GET') {
      if(req.query?.template) {
        if(!session.isSuperAdmin) return res.status(403).json({success:false});
        res.setHeader('Cache-Control','private, no-store');
        const id=req.query.template==='active' ? await currentTemplate() : String(req.query.template);
        if(!id) return res.json({success:true,template:null});
        if(!/^[a-f0-9]{32}$/.test(id)) return res.status(400).json({success:false});
        const template=await getKvObject(templateKey+id);
        return res.status(template?200:404).json({success:!!template,template});
      }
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
      const { delegateId, utrVerified, rejectReason, checkedInDay1, checkedInDay2, checkedInAt } =
        req.body || {};
      if (!delegateId || typeof delegateId !== 'string') {
        res.status(400).json({ success: false, message: 'delegateId is required.' });
        return;
      }

      const patch: Record<string, any> = {};
      const reason = String(rejectReason || '').trim();
      if (rejectReason !== undefined && (!finance || reason.length < 3 || reason.length > 300 || utrVerified === true)) {
        return res.status(400).json({ success: false, message: 'Provide a reason of 3 to 300 characters.' });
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

      const now = new Date();
      const result = await mutateCollection<any>(KV_DELEGATES_KEY, rows => {
        const item = rows.find(d => d.delegateId === delegateId.trim());
        if (!item) return { result: {} };
        let issued = false;
        if (reason || typeof utrVerified === 'boolean') {
          if ((req.body.paymentVersion ?? 0) !== (item.paymentVersion ?? 0) &&
              !(utrVerified === true && item.utrVerified && !reason)) {
            return { result: { error: 'Payment changed. Refresh and review the current record.' } };
          }
          if (reason && (item.utrVerified || /desk|cash/i.test(item.paymentMode))) {
            return { result: { error: 'Only unverified electronic payments can be returned.' } };
          }
          const reference = String(item.utrNumber || '').trim().toUpperCase();
          if (utrVerified && !item.utrVerified && /^[A-Z0-9]{12}$/.test(reference) &&
              rows.some(other => other.delegateId !== item.delegateId && other.utrVerified &&
                String(other.utrNumber || '').trim().toUpperCase() === reference)) {
            return {result:{error:'Another verified payment already uses this reference.'}};
          }
          if (utrVerified && item.rejectionReason) return { result: { error: 'Awaiting corrected proof.' } };
          if (reason || Boolean(item.utrVerified) !== utrVerified) {
            issued = utrVerified === true;
            item.utrVerified = issued;
            item.utrVerifiedAt = issued ? now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : undefined;
            item.verifiedAtIso = issued ? now.toISOString() : undefined;
            item.rejectionReason = reason || undefined;
            item.paymentVersion = (item.paymentVersion || 0) + 1;
            item.paymentHistory = [...(item.paymentHistory || []), {
              at: now.toISOString(), by: session.email, reason, reference: item.utrNumber,
              action: reason ? 'Correction requested' : issued ? (/desk|cash/i.test(item.paymentMode) ? 'Cash collected' : 'Verified') : 'Verification reversed',
            }];
          }
        }
        Object.assign(item, patch);
        return { next: rows, result: { updated: item, issued } };
      });
      if (result.error) return res.status(409).json({success:false, message:result.error});
      const updated = result.updated;
      if (!updated) {
        return res.status(404).json({ success: false, message: 'Delegate not found.' });
      }
      let receiptEmailSent = false;
      if (result.issued || reason) {
        const emailRes = await sendDelegateReceiptEmail(updated).catch(() => ({ ok: false }));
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
      if(action==='save_template'){
        if(!session.isSuperAdmin) return res.status(403).json({success:false});
        if(!hasKvConfig() && process.env.NODE_ENV==='production') return res.status(503).json({success:false});
        const t=req.body.template;
        let id='';
        if(t!==null){
          if(typeof t?.image!=='string' || t.image.length>1400000 ||
            !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(t.image) ||
            !Number.isInteger(t.y) || t.y<15 || t.y>70 ||
            !Number.isInteger(t.x) || t.x<10 || t.x>90 ||
            !Number.isInteger(t.bottom) || t.bottom<12 || t.bottom>85 ||
            !/^#[a-fA-F0-9]{6}$/.test(t.color))
            return res.status(400).json({success:false});
          id=randomBytes(16).toString('hex');
          await setKvObject(templateKey+id,{image:t.image,x:t.x,y:t.y,bottom:t.bottom,color:t.color});
        }
        await setKvObject(templateKey+'active',{id});
        return res.status(200).json({success:true});
      }
      if (action === 'issue_certificates') {
        if(!session.isSuperAdmin) return res.status(403).json({success:false,message:'Super admin access required.'});
        const templateId=await currentTemplate();
        const papers=await listKvArray(KV_SUBMISSIONS_KEY);
        const matches=new Set(papers.map(p=>JSON.stringify([p.trackingId,String(p.email||'').trim().toLowerCase()])));
        const issued=await mutateCollection<any[]>(KV_DELEGATES_KEY, rows=>{
          const recipients:any[]=[];
          const now=new Date().toISOString();
          for(const d of rows){
            // Revoked certificates require an intentional individual reissue.
            if(!d.utrVerified || d.certificate || !d.delegateId || !d.email ||
              !matches.has(JSON.stringify([d.delegateId,String(d.email).trim().toLowerCase()]))) continue;
            issueParticipation(d,session.email,now,templateId);
            recipients.push(d);
          }
          return recipients.length ? {next:rows,result:recipients} : {result:[]};
        },[],papers);
        // Keep provider calls outside the transaction, which can retry.
        let sent=0;
        for(let i=0;i<issued.length;i+=3){
          const batch=await Promise.allSettled(issued.slice(i,i+3).map(d=>sendCertificateEmail(d)));
          sent+=batch.filter(r=>r.status==='fulfilled' && r.value.ok).length;
        }
        return res.status(200).json({success:true,issued:issued.length,sent,failed:issued.length-sent});
      }
      if(action==='email_certificate'){
        if(!session.isSuperAdmin)return res.status(403).json({success:false,message:'Super admin access required.'});
        const [allDelegates, papers] = await Promise.all([
          listKvArray(KV_DELEGATES_KEY),
          listKvArray(KV_SUBMISSIONS_KEY),
        ]);
        const d = allDelegates.find(row=>row.delegateId===delegateId);
        const hasPaper = d && papers.some(p =>
          String(p.trackingId || '').trim().toUpperCase() === String(d.delegateId || '').trim().toUpperCase() &&
          String(p.email || '').trim().toLowerCase() === String(d.email || '').trim().toLowerCase()
        );
        if(!d?.certificate?.id || d.certificate.id!==req.body.expectedId || d.certificate.revokedAt || !d.utrVerified || !hasPaper)
          return res.status(409).json({success:false,message:'No matching active certificate for a manuscript author. Sync and retry.'});
        const mail=await sendCertificateEmail(d);
        return res.status(mail.ok?200:502).json({success:mail.ok});
      }
      if (action === 'issue_certificate' || action === 'revoke_certificate') {
        if (!session.isSuperAdmin) return res.status(403).json({success:false,message:'Super admin access required.'});
        const issue = action === 'issue_certificate';
        const [templateId, papers] = issue
          ? await Promise.all([currentTemplate(), listKvArray(KV_SUBMISSIONS_KEY)])
          : ['', []];
        const paperSet = new Set(
          papers.map(p => JSON.stringify([String(p.trackingId || '').trim().toUpperCase(), String(p.email || '').trim().toLowerCase()]))
        );
        const result = await mutateCollection<{error?:string; updated?:any}>(KV_DELEGATES_KEY, rows=>{
          const item = rows.find(d=>d.delegateId===delegateId);
          if(!item || !delegateId || (item.certificate?.id ?? '') !== req.body.expectedId || item.registeredAt !== req.body.registeredAt)
            return {result:{error:'Registration changed. Sync and try again.'}};
          const active = item.certificate && !item.certificate.revokedAt;
          if(issue && !item.utrVerified)
            return {result:{error:'Verified payment is required.'}};
          if(issue && !paperSet.has(JSON.stringify([String(item.delegateId || '').trim().toUpperCase(), String(item.email || '').trim().toLowerCase()])))
            return {result:{error:'Manuscript submission is required before issuing a certificate.'}};
          if(issue ? active : !active) return {result:{error:'Certificate status changed. Sync and try again.'}};
          const at = new Date().toISOString();
          if(issue) issueParticipation(item,session.email,at,templateId);
          else {
            item.certificate={...item.certificate,revokedAt:at};
            item.certificateHistory=[...(item.certificateHistory||[]),{id:item.certificate.id,action,by:session.email,at}];
          }
          return {next:rows,result:{updated:item}};
        });
        if(result.error)return res.status(409).json({success:false,message:result.error});
        const emailSent=issue ? await sendCertificateEmail(result.updated).then(r=>r.ok).catch(()=>false) : undefined;
        return res.status(200).json({success:true,delegate:result.updated,emailSent});
      }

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
      if (emailRes.ok && target.utrVerified) {
        await mutateCollection(KV_DELEGATES_KEY, rows => {
          const current = rows.find(d => d.delegateId === target.delegateId);
          if (!current || current.registeredAt !== target.registeredAt) return {result:false};
          current.paymentHistory = [...(current.paymentHistory || []), {
            at:new Date().toISOString(), by:session.email, action:'Receipt reissued', reference:target.utrNumber
          }];
          return {next:rows,result:true};
        });
      }
      res.status(emailRes.ok ? 200 : 502).json({
        success: emailRes.ok,
        message: emailRes.ok
          ? `Registration documents emailed to ${target.email}`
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
      res.status(200).json({ success: true, cloudSynced: hasKvConfig(), deleted });
      return;
    }

    res.status(405).json({ success: false, message: 'Method Not Allowed' });
  } catch (err) {
    console.error('[admin api/delegates error]', err);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
