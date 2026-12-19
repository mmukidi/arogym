import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoServer } from '../src/marketplace-demo-server.mjs';
import { SYNTHETIC_LOCAL_OPERATOR } from '../src/identity-local.mjs';

const password = 'local-pass-1';
const profile = (slug, name) => ({ slug, name, bio: 'Synthetic profile for local development only.', languages: ['Telugu', 'English'], goals: ['Strength', 'General fitness'], specialties: ['Strength'], formats: ['Online'], timeZone: 'America/New_York', startingRate: { currency: 'USD', amount: 11900 }, credentialReference: 'issuer-reference-only', country: 'US', payoutCurrency: 'USD' });

async function setup(t, options = {}) {
  const app = createDemoServer(options);
  const origin = await app.listen();
  t.after(() => app.close());
  function browser() {
    let cookie = '', csrf = '';
    async function call(path, data, extra = {}) {
      const headers = { ...(cookie ? { cookie } : {}), ...(data !== undefined ? { 'content-type': 'application/json', origin, 'x-arogym-demo': '1', 'x-demo-csrf': csrf } : {}), ...extra };
      const response = await fetch(origin + path, { method: data === undefined ? 'GET' : 'POST', headers, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
      const set = response.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      const json = response.headers.get('content-type')?.includes('application/json') ? await response.json() : await response.text();
      if (response.ok && json?.csrf) csrf = json.csrf;
      return { status: response.status, json };
    }
    return { call, async ok(path, body) { const result = await call(path, body); assert.equal(result.status, 200, JSON.stringify(result.json)); return result.json; } };
  }
  return { origin, browser };
}

test('local auth lifecycle, lockout, expiry and disabled persona switch', async (t) => {
  let now = Date.parse('2026-12-16T12:00:00.000Z');
  const { browser } = await setup(t, { identityNow: () => now, sessionTtlMs: 5000 });
  const user = browser(), trainer = browser(), stranger = browser();
  assert.equal((await stranger.call('/api/session', { persona: 'operator' })).status, 403);
  assert.equal((await user.call('/api/signup', { email: 'ada@local.test', password: 'short', role: 'customer' })).status, 400);
  assert.equal((await user.call('/api/signup', { email: 'ada@local.test', password, role: 'operator' })).status, 400);
  const created = await user.ok('/api/signup', { email: 'Ada@Local.test', password, role: 'customer' });
  assert.equal(created.result.syntheticLocal, true);
  assert.equal((await user.call('/api/login', { email: 'ada@local.test', password })).status, 403);
  await user.ok('/api/verify-email', { token: created.result.localDevToken });
  const session = await user.ok('/api/login', { email: 'ada@local.test', password });
  assert.equal(session.auth.mode, 'local-identity');
  assert.equal(session.auth.productionAuth, false);
  const prior = user;
  await user.ok('/api/logout', {});
  assert.equal((await prior.call('/api/state')).status, 401);
  const again = await user.ok('/api/login', { email: 'ada@local.test', password });
  const second = browser();
  await second.ok('/api/login', { email: 'ada@local.test', password });
  await user.ok('/api/logout-everywhere', {});
  assert.equal((await second.call('/api/state')).status, 401);
  assert.equal(again.identity.id.length > 0, true);
  const reset = await trainer.ok('/api/request-reset', { email: 'ada@local.test' });
  await trainer.ok('/api/reset-password', { token: reset.localDevToken, password: 'local-pass-2' });
  assert.equal((await user.call('/api/login', { email: 'ada@local.test', password })).status, 401);
  await user.ok('/api/login', { email: 'ada@local.test', password: 'local-pass-2' });
  for (let i = 0; i < 4; i += 1) assert.equal((await stranger.call('/api/login', { email: 'ada@local.test', password: 'wrong-password-1' })).status, 401);
  assert.equal((await stranger.call('/api/login', { email: 'ada@local.test', password: 'wrong-password-1' })).json.error, 'Too many attempts');
  now += 5001;
  assert.equal((await user.call('/api/state')).status, 401);
});

test('trainer application is the request body, and operator can decline, suspend and reinstate', async (t) => {
  const { browser } = await setup(t);
  const trainer = browser(), ops = browser(), customer = browser();
  const trainerAccount = await trainer.ok('/api/signup', { email: 'coach@local.test', password, role: 'trainer' });
  await trainer.ok('/api/verify-email', { token: trainerAccount.result.localDevToken });
  await trainer.ok('/api/login', { email: 'coach@local.test', password });
  const customerAccount = await customer.ok('/api/signup', { email: 'client@local.test', password, role: 'customer' });
  await customer.ok('/api/verify-email', { token: customerAccount.result.localDevToken });
  await customer.ok('/api/login', { email: 'client@local.test', password });
  await ops.ok('/api/login', SYNTHETIC_LOCAL_OPERATOR);
  assert.equal((await customer.call('/api/submit-profile', profile('nope', 'Nope'))).status, 403);
  assert.equal((await trainer.call('/api/submit-profile', {})).status, 400);
  assert.equal((await trainer.call('/api/submit-profile', { ...profile('bad-goal', 'Bad'), goals: ['Weight management'] })).status, 400);
  const submitted = await trainer.ok('/api/submit-profile', profile('kiran-coach', 'Coach Kiran'));
  assert.equal(submitted.state.identity.profile.name, 'Coach Kiran');
  assert.equal(submitted.state.identity.profile.credentialReference, 'issuer-reference-only');
  await ops.ok('/api/decline-trainer', { trainer: submitted.result.id });
  assert.equal((await customer.ok('/api/state')).directory.length, 0);
  await trainer.ok('/api/submit-profile', profile('kiran-coach', 'Coach Kiran'));
  await ops.ok('/api/approve', { trainer: submitted.result.id, evidence: 'synthetic-demo-only' });
  await ops.ok('/api/suspend-trainer', { trainer: submitted.result.id });
  assert.equal((await customer.ok('/api/directory?language=Telugu')).length, 0);
  await ops.ok('/api/reinstate', { trainer: submitted.result.id, evidence: 'rechecked-reference' });
  const listed = await customer.ok('/api/directory?specialty=Strength&language=Telugu');
  assert.equal(listed.length, 1);
  assert.equal(listed[0].name, 'Coach Kiran');
  assert.equal((await customer.ok('/api/directory?language=Hindi')).length, 0);
  const hours = await trainer.ok('/api/availability', { timeZone: 'America/New_York', windows: [{ weekday: 3, startMinute: 540, endMinute: 660 }] });
  assert.equal(hours.result.dstSamples[0].winter, '2026-01-07T14:00:00.000Z');
  assert.equal(hours.result.dstSamples[0].summer, '2026-07-01T13:00:00.000Z');
  const start = '2026-12-16T14:00:00.000Z';
  assert.equal((await customer.ok('/api/state')).slots[submitted.result.id].some((slot) => slot.start === start), true);
  assert.equal((await customer.ok('/api/directory?available=1')).length, 1);
  const other = browser();
  const otherAccount = await other.ok('/api/signup', { email: 'client-b@local.test', password, role: 'customer' });
  await other.ok('/api/verify-email', { token: otherAccount.result.localDevToken });
  await other.ok('/api/login', { email: 'client-b@local.test', password });
  await customer.ok('/api/book', { trainer: submitted.result.id, start });
  assert.equal((await other.call('/api/book', { trainer: submitted.result.id, start })).json.error, 'Slot unavailable');
  const consult = (await trainer.ok('/api/state')).consults[0];
  await trainer.ok('/api/consult', { id: consult.id, event: 'confirm' });
  await customer.ok('/api/consult', { id: consult.id, event: 'cancel' });
  assert.equal((await other.ok('/api/book', { trainer: submitted.result.id, start })).result.state, 'requested');
});

test('workspace forms, expired invoice reissue and scoped dispute payable balance', async (t) => {
  const { browser } = await setup(t, { allowDevPersonas: true });
  const coach = browser(), client = browser(), ops = browser();
  await coach.ok('/api/session', { persona: 'trainer' });
  await client.ok('/api/session', { persona: 'customer' });
  await ops.ok('/api/session', { persona: 'operator' });
  const body = profile('demo-coach', 'Demo Trainer · Kiran');
  const submitted = await coach.ok('/api/submit-profile', body);
  await ops.ok('/api/approve', { trainer: submitted.result.id });
  const offer = (await coach.ok('/api/offer', { name: 'Sample Personal', kind: 'personal', currency: 'USD', amount: 11900, inclusions: ['Sample plan'] })).result;
  const rel = (await client.ok('/api/request', { trainer: submitted.result.id, consent: 'pilot-v1' })).result.id;
  await coach.ok('/api/transition', { relationship: rel, event: 'accept' });
  const checkout = (await client.ok('/api/checkout', { relationship: rel, offer: offer.id, offerVersion: offer.version, terms: 'synthetic-commerce-v1' })).result;
  await ops.ok('/api/advance-clock', {});
  const reissued = (await client.ok('/api/reissue', { subscription: checkout.subscription.id })).result;
  assert.notEqual(reissued.invoice.id, checkout.invoice.id);
  await ops.ok('/api/test-pay', { invoice: reissued.invoice.id });
  await coach.ok('/api/publish', { relationship: rel, kind: 'workout', expectedVersion: 0, items: ['Sample movement'] });
  await coach.ok('/api/publish', { relationship: rel, kind: 'nutrition', expectedVersion: 0, items: ['Synthetic food pattern'] });
  await coach.ok('/api/publish', { relationship: rel, kind: 'supplement-education', expectedVersion: 0, items: ['Synthetic supplement education'] });
  const plan = (await client.ok('/api/workspace?relationship=' + rel)).plans.find((item) => item.kind === 'workout');
  await client.ok('/api/log', { relationship: rel, kind: 'workout', text: 'Completed sample movement', planId: plan.id });
  const meal = (await client.ok('/api/log', { relationship: rel, kind: 'meal', text: 'Vegetable upma' })).result;
  await coach.ok('/api/log', { relationship: rel, kind: 'meal-feedback', text: 'Thanks for the sample log', mealId: meal.id });
  const workspace = await client.ok('/api/workspace?relationship=' + rel);
  assert.equal(workspace.plans.length, 3);
  assert.equal(workspace.entries.at(-1).kind, 'meal-feedback');
  const opened = await ops.ok('/api/test-dispute', { invoice: reissued.invoice.id, type: 'dispute.opened' });
  const balance = opened.state.queue.balances.find((item) => item.currency === 'USD');
  assert.equal(balance.held, true);
  assert.equal(balance.payable, 0);
  assert.ok(balance.available > 0);
  assert.equal((await ops.call('/api/payout', { trainer: submitted.result.id, currency: 'USD', amount: 1 })).status, 400);
  const won = await ops.ok('/api/test-dispute', { invoice: reissued.invoice.id, type: 'dispute.won', dispute: 'demo-dispute-' + reissued.invoice.id });
  assert.equal(won.state.queue.balances.find((item) => item.currency === 'USD').payable, balance.available);
});
