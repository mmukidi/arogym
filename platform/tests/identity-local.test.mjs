import test from 'node:test';
import assert from 'node:assert/strict';
import { openLocalIdentity } from '../src/identity-local.mjs';
import { openMarketplaceStore, CONSENT_VERSION } from '../src/marketplace-store.mjs';

const password = 'local-pass-1';
const operator = { email: 'operator@local.test', password: 'local-operator-pass' };

function setup(t, { ttl = 60 * 60 * 1000 } = {}) {
  let now = Date.parse('2026-12-16T12:00:00.000Z');
  const identity = openLocalIdentity({ now: () => now, sessionTtlMs: ttl, operators: [operator] });
  const store = openMarketplaceStore({ verifySession: (token) => identity.verifySession(token), operatorSubjects: identity.operatorSubjects(), now: () => new Date(now).toISOString() });
  t.after(() => { store.close(); identity.close(); });
  return { identity, store, advance: (ms) => { now += ms; } };
}

test('signup, verify, login, logout and reset for customer and trainer', t => {
  const { identity, store } = setup(t);
  assert.throws(() => identity.signup({ email: 'ada@local.test', password: 'short', role: 'customer' }), /Invalid password/);
  assert.throws(() => identity.signup({ email: 'ada@local.test', password, role: 'operator' }), /Invalid input/);
  const customer = identity.signup({ email: 'Ada@Local.test', password, role: 'customer' });
  const trainer = identity.signup({ email: 'trainer@local.test', password, role: 'trainer' });
  assert.equal(customer.email, 'ada@local.test');
  assert.throws(() => identity.signup({ email: 'ada@local.test', password, role: 'customer' }), /already registered/);
  assert.throws(() => identity.login({ email: 'ada@local.test', password }), /not verified/);
  identity.verifyEmail({ token: customer.localDevToken });
  assert.throws(() => identity.verifyEmail({ token: customer.localDevToken }), /expired token/);
  const session = identity.login({ email: 'ada@local.test', password });
  assert.deepEqual(Object.keys(identity.verifySession(session.token)).sort(), ['subject', 'verified']);
  assert.equal(identity.verifySession(session.token).verified, true);
  assert.throws(() => store.reviewTrainer(session.token, 'x', 'approved', {}), /Forbidden|Not found|Unauthenticated/);
  identity.logout(session.token);
  assert.equal(identity.verifySession(session.token), null);
  identity.verifyEmail({ token: trainer.localDevToken });
  const trainerSession = identity.login({ email: 'trainer@local.test', password });
  const other = identity.login({ email: 'trainer@local.test', password });
  identity.logoutEverywhere(trainerSession.token);
  assert.equal(identity.verifySession(other.token), null);
  const reset = identity.requestReset({ email: 'missing@local.test' });
  assert.equal(reset.localDevToken, null);
  const realReset = identity.requestReset({ email: 'ada@local.test' });
  identity.resetPassword({ token: realReset.localDevToken, password: 'local-pass-2' });
  assert.throws(() => identity.login({ email: 'ada@local.test', password }), /Invalid email or password/);
  assert.equal(identity.login({ email: 'ada@local.test', password: 'local-pass-2' }).role, 'customer');
  assert.equal(CONSENT_VERSION, 'pilot-v1');
});

test('lockout, expiry and operator provisioning share the verifySession boundary', t => {
  const { identity, store, advance } = setup(t, { ttl: 1000 });
  const account = identity.signup({ email: 'lock@local.test', password, role: 'customer' });
  identity.verifyEmail({ token: account.localDevToken });
  for (let i = 0; i < 4; i += 1) assert.throws(() => identity.login({ email: 'lock@local.test', password: 'wrong-password-1' }), /Invalid email or password/);
  assert.throws(() => identity.login({ email: 'lock@local.test', password: 'wrong-password-1' }), /Too many attempts/);
  assert.throws(() => identity.login({ email: 'lock@local.test', password }), /Too many attempts/);
  advance(15 * 60 * 1000 + 1);
  const session = identity.login({ email: 'lock@local.test', password });
  assert.equal(store.myIdentity(session.token).operator, false);
  advance(1001);
  assert.equal(identity.verifySession(session.token), null);
  assert.throws(() => store.myIdentity(session.token), /Unauthenticated/);
  for (let i = 0; i < 4; i += 1) assert.throws(() => identity.login({ email: operator.email, password: 'wrong-password-1' }), /Invalid email or password/);
  assert.throws(() => identity.login({ email: operator.email, password: 'wrong-password-1' }), /Too many attempts/);
  advance(15 * 60 * 1000 + 1);
  const ops = identity.login(operator);
  assert.equal(store.myIdentity(ops.token).operator, true);
  assert.equal(identity.verifySession('client'), null);
});
