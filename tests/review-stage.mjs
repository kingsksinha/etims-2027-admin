// Run after npm run build. Use only in-memory storage and a stub mail provider.
import assert from 'node:assert/strict';
import handler from '../dist-api/submissions.js';
import { COOKIE_NAME, KV_SUBMISSIONS_KEY, mutateCollection, signJwt } from '../dist-api/_utils.js';
import { getEmailLogs } from '../dist-api/_emailLogs.js';
import { retryEmailLogEntry } from '../dist-api/_emailRetry.js';

process.env.NODE_ENV = 'test';
for (const key of ['VERCEL','KV_REST_API_URL','KV_REST_API_TOKEN','RESEND_API_KEY']) delete process.env[key];
process.env.BREVO_API_KEY = 'test-only';
process.env.JWT_SECRET = 'local-test-only';
const messages = [];
let fail = false;
globalThis.fetch = async (url, options) => {
  assert.equal(url, 'https://api.brevo.com/v3/smtp/email');
  messages.push(JSON.parse(options.body));
  return Response.json({}, {status: fail ? 503 : 201});
};
const trackingId = 'TEST-1';
const email = 'author@example.test';
const session = { email: 'editor@example.test', isSuperAdmin: true, role:'admin' };
const headers = { cookie: COOKIE_NAME + '=' + signJwt(session) };
await mutateCollection(KV_SUBMISSIONS_KEY, () => ({
  next: [{trackingId, email, authorName:'A & B', paperTitle:'Title <X>'}], result:true
}));
async function change(reviewStatus, extra = {}) {
  const res = { setHeader(){}, status(n){this.code=n;return this}, json(data){this.data=data} };
  await handler({method:'PATCH', headers, body:{trackingId, reviewStatus, email:'other@example.test', ...extra}},res);
  return res;
}
assert.equal((await change('Accepted',{trackingId:'absent'})).code,404);
assert.equal((await change('Invalid')).code,400);
assert.equal((await change('Submitted')).data.statusEmail,'unchanged');
assert.equal(messages.length,0);
for(const stage of ['Plagiarism Check','Under Review','Accepted','Submitted']){
  const count = messages.length;
  const responses = await Promise.all([change(stage), change(stage)]);
  assert.deepEqual(responses.map(r=>r.data.statusEmail).sort(),['sent','unchanged']);
  assert.equal(messages.length,count+1);
  const msg = messages.at(-1);
  assert.deepEqual(msg.to,[{email}]);
  for(const text of [stage,trackingId,'Title &lt;X&gt;','A &amp; B','/dashboard']) assert.ok(msg.htmlContent.includes(text));
}
fail = true;
const saved = await change('Plagiarism Check');
assert.equal(saved.data.statusEmail,'failed');
assert.equal(saved.data.submission.reviewStatus,'Plagiarism Check');
fail = false;
const log = (await getEmailLogs())[0];
assert.equal(log.status,'failed');
assert.equal((await retryEmailLogEntry(log,session,{headers},'different@example.test')).ok,false);
assert.equal((await retryEmailLogEntry(log,session,{headers})).ok,true);
assert.ok(messages.at(-1).subject.includes('Plagiarism Check'));
const count = messages.length;
assert.equal((await change(undefined,{similarityScore:8,autoAdvance:true})).data.statusEmail,'sent');
assert.ok(messages.at(-1).htmlContent.includes('Under Review'));
assert.equal((await retryEmailLogEntry(log,session,{headers})).ok,false);
assert.equal(messages.length,count+1);
console.log('PASS review cycle, recipients, duplicate prevention, failure, retry and combined similarity email');
