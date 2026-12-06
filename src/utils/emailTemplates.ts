export type BroadcastTemplateId = 'roomChange' | 'scheduleUpdate' | 'paymentReminder' | 'custom';

export interface BroadcastTemplate {
  id: BroadcastTemplateId;
  label: string;
  description: string;
  subject: string;
  plainText: string;
  html: string;
}

export function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const BROADCAST_TEMPLATES: Record<BroadcastTemplateId, BroadcastTemplate> = {
  roomChange: {
    id: 'roomChange',
    label: 'Room Change',
    description: 'Notify presenters about a relocated technical session room or time slot',
    subject: 'Room Change: {{paperTitle}} - ETIMS 2027',
    plainText: `Dear {{fullName}} ({{delegateId}}),

Your presentation "{{paperTitle}}" has been relocated:

New Venue: {{newRoom}}
Time: {{timeSlot}}
Date: {{date}}

Please arrive 10 minutes early. Contact the ETIMS 2027 Secretariat for any questions.`,
    html: `<div style="font-family:'Segoe UI',Arial,sans-serif;max-width:600px;margin:0 auto;color:#1C1917;">
  <h2 style="color:#7B1123;margin:0 0 12px;">Session Room Change</h2>
  <p style="margin:0 0 12px;">Dear <strong>{{fullName}}</strong> ({{delegateId}}),</p>
  <p style="margin:0 0 14px;">Your presentation "<strong>{{paperTitle}}</strong>" has been relocated:</p>
  <div style="background:#FAF8F5;border-left:4px solid #BF982E;padding:12px 16px;margin:16px 0;border-radius:0 8px 8px 0;">
    <strong>New Venue:</strong> {{newRoom}}<br/>
    <strong>Time:</strong> {{timeSlot}}<br/>
    <strong>Date:</strong> {{date}}
  </div>
  <p style="margin:0;color:#57534E;font-size:13px;">Please arrive 10 minutes early. Contact the ETIMS 2027 Secretariat for any questions.</p>
</div>`,
  },
  scheduleUpdate: {
    id: 'scheduleUpdate',
    label: 'Schedule Update',
    description: 'General conference schedule or keynote timing announcement',
    subject: 'Schedule Update - ETIMS 2027',
    plainText: `Dear {{fullName}} ({{delegateId}}),

The ETIMS 2027 conference schedule has been updated for delegates from {{institution}}.

Dates: 23–24 July 2027
Venue: NSIT Campus, Amhara, Bihta, Patna
Portal: https://etims--2027.vercel.app/dates

Please check the portal for your latest session timings and check-in desk instructions.`,
    html: `<div style="font-family:'Segoe UI',Arial,sans-serif;max-width:600px;margin:0 auto;color:#1C1917;">
  <h2 style="color:#7B1123;margin:0 0 12px;">Conference Schedule Update</h2>
  <p style="margin:0 0 12px;">Dear <strong>{{fullName}}</strong> ({{delegateId}}),</p>
  <p style="margin:0 0 14px;">The ETIMS 2027 conference schedule has been updated for delegates from <strong>{{institution}}</strong>.</p>
  <div style="background:#FAF8F5;border-left:4px solid #BF982E;padding:12px 16px;margin:16px 0;border-radius:0 8px 8px 0;">
    <strong>Dates:</strong> 23–24 July 2027<br/>
    <strong>Venue:</strong> NSIT Campus, Amhara, Bihta, Patna<br/>
    <strong>Portal:</strong> https://etims--2027.vercel.app/dates
  </div>
  <p style="margin:0;color:#57534E;font-size:13px;">Please check the portal for your latest session timings and check-in desk instructions.</p>
</div>`,
  },
  paymentReminder: {
    id: 'paymentReminder',
    label: 'Payment Reminder',
    description: 'Remind pending delegates to complete UTR verification',
    subject: 'Payment Verification Reminder ({{delegateId}}) - ETIMS 2027',
    plainText: `Dear {{fullName}},

Your UTR verification for Delegate Pass ID {{delegateId}} ({{category}}) is currently pending.

Please complete your registration fee transfer and reply with your 12-character UTR reference if you have not already submitted it so we can issue your Official Delegate I-Card.

Ignore this notice if your payment was verified today.`,
    html: `<div style="font-family:'Segoe UI',Arial,sans-serif;max-width:600px;margin:0 auto;color:#1C1917;">
  <h2 style="color:#7B1123;margin:0 0 12px;">Registration Payment Reminder</h2>
  <p style="margin:0 0 12px;">Dear <strong>{{fullName}}</strong>,</p>
  <p style="margin:0 0 14px;">Your UTR verification for Delegate Pass ID <strong>{{delegateId}}</strong> ({{category}}) is currently pending.</p>
  <div style="background:#FAF8F5;border-left:4px solid #BF982E;padding:12px 16px;margin:16px 0;border-radius:0 8px 8px 0;">
    Please complete your registration fee transfer and reply with your 12-character UTR reference if you have not already submitted it so we can issue your Official Delegate I-Card.
  </div>
  <p style="margin:0;color:#57534E;font-size:13px;">Ignore this notice if your payment was verified today.</p>
</div>`,
  },
  custom: {
    id: 'custom',
    label: 'Custom',
    description: 'Blank announcement supporting {{fullName}}, {{delegateId}}, {{institution}}, {{category}}',
    subject: 'Important Announcement - ETIMS 2027',
    plainText: `Dear {{fullName}} ({{delegateId}}),

Write your announcement for delegates from {{institution}} ({{category}}) here.

Warm regards,
ETIMS 2027 Organizing Secretariat`,
    html: `<div style="font-family:'Segoe UI',Arial,sans-serif;max-width:600px;margin:0 auto;color:#1C1917;">
  <h2 style="color:#7B1123;margin:0 0 12px;">Conference Announcement</h2>
  <p style="margin:0 0 12px;">Dear <strong>{{fullName}}</strong> ({{delegateId}}),</p>
  <p style="margin:0 0 14px;">Write your announcement for delegates from {{institution}} ({{category}}) here.</p>
  <p style="margin:0;color:#57534E;font-size:13px;">Warm regards,<br/>ETIMS 2027 Organizing Secretariat</p>
</div>`,
  },
};

export function plainTextToEmailHtml(plainText: string): string {
  const blocks = plainText
    .trim()
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
  if (blocks.length === 0) return '';
  const paragraphs = blocks
    .map((block) => {
      const safeLines = escapeHtml(block).replace(/\n/g, '<br/>');
      return `<p style="margin:0 0 12px;line-height:1.6;color:#1C1917;">${safeLines}</p>`;
    })
    .join('\n');
  return `<div style="font-family:'Segoe UI',Arial,sans-serif;max-width:600px;margin:0 auto;color:#1C1917;">\n${paragraphs}\n</div>`;
}

export function substituteBroadcastPlaceholders(
  input: string,
  variables: Record<string, string>,
  escapeValues = true
): string {
  return input.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => {
    const raw = variables[key] ?? '';
    return escapeValues ? escapeHtml(raw) : raw;
  });
}

export function renderTemplate(
  templateId: string,
  variables: Record<string, string>
): { subject: string; html: string } {
  const tpl =
    BROADCAST_TEMPLATES[templateId as BroadcastTemplateId] || BROADCAST_TEMPLATES.custom;
  return {
    subject: substituteBroadcastPlaceholders(tpl.subject, variables, false),
    html: substituteBroadcastPlaceholders(tpl.html, variables, true),
  };
}
