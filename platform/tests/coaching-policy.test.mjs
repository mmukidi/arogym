import test from 'node:test';
import assert from 'node:assert/strict';
import { actions, canAccess, nextRelationshipStatus, publishPlan } from '../src/coaching-policy.mjs';
const client = { id: 'c1', roles: ['client'] };
const trainer = { id: 't1', roles: ['trainer'], verified: true, scopes: ['general-nutrition', 'general-supplement-education'] };
const relationship = { id: 'r1', clientId: 'c1', trainerId: 't1', status: 'active' };
const resource = { relationshipId: 'r1' };
for (const [action, roles] of Object.entries(actions)) {
  test(`P0-AUTH ${action}: authorized roles only`, () => {
    assert.equal(canAccess(client, relationship, action, resource), roles.includes('client'));
    assert.equal(canAccess(trainer, relationship, action, resource), roles.includes('trainer'));
  });
  test(`P0-ISO ${action}: cross-client, revoked and guest access denied`, () => {
    assert.equal(canAccess({ ...trainer, id: 't2' }, relationship, action, resource), false);
    assert.equal(canAccess(trainer, relationship, action, { relationshipId: 'r2' }), false);
    for (const status of ['requested', 'accepted', 'suspended', 'ended', 'declined']) assert.equal(canAccess(trainer, { ...relationship, status }, action, resource), false);
    assert.equal(canAccess(null, relationship, action, resource), false);
  });
}
test('P0-AUTH role forgery, unknown actions, missing resource and unverified trainer denied', () => {
  assert.equal(canAccess({ ...client, roles: ['trainer'] }, relationship, 'plan.publish', resource), false);
  assert.equal(canAccess({ ...trainer, verified: false }, relationship, 'workspace.read', resource), false);
  assert.equal(canAccess(trainer, relationship, 'constructor', resource), false);
  assert.equal(canAccess(trainer, relationship, 'workspace.read'), false);
  assert.equal(canAccess({ id: 'admin', roles: ['admin'] }, relationship, 'workspace.read', resource), false);
  assert.equal(canAccess({ ...trainer, scopes: [] }, relationship, 'supplement.suggest', resource), false);
  assert.equal(canAccess(trainer, { ...relationship, clientId: 't1' }, 'workspace.read', resource), false);
});
test('P0-LIFE relationship lifecycle and illegal transitions', () => {
  assert.equal(nextRelationshipStatus('requested', 'accept'), 'accepted');
  assert.equal(nextRelationshipStatus('accepted', 'activate'), 'active');
  assert.equal(nextRelationshipStatus('active', 'suspend'), 'suspended');
  assert.equal(nextRelationshipStatus('suspended', 'resume'), 'active');
  assert.equal(nextRelationshipStatus('active', 'end'), 'ended');
  assert.throws(() => nextRelationshipStatus('ended', 'resume'));
  assert.throws(() => nextRelationshipStatus('requested', 'activate'));
  assert.throws(() => nextRelationshipStatus('constructor', 'accept'));
});
const input = { actor: trainer, relationship, expectedVersion: 0, kind: 'workout', items: ['Squat 3 x 10'], now: '2026-12-14T22:00:00Z' };
test('P0-PLAN publish immutable new version, preserve previous', () => {
  const first = publishPlan(input);
  const second = publishPlan({ ...input, prior: first, expectedVersion: 1, items: ['Squat 3 x 12'] });
  assert.equal(first.version, 1); assert.equal(second.version, 2);
  assert.deepEqual(first.items, ['Squat 3 x 10']); assert.ok(Object.isFrozen(first.items));
  assert.equal(second.authorId, trainer.id);
});
test('P0-PLAN deny stale, invalid, unrelated, unqualified and unauthorized writes', () => {
  const prior = publishPlan(input);
  for (const patch of [{ actor: client }, { expectedVersion: 1 }, { items: [] }, { items: [' '] }, { items: [42] }, { kind: 'medical' }, { now: 'invalid' }, { prior: { ...prior, relationshipId: 'r2' }, expectedVersion: 1 }, { prior, expectedVersion: 0 }, { kind: 'nutrition', actor: { ...trainer, scopes: [] } }]) assert.throws(() => publishPlan({ ...input, ...patch }));
  assert.equal(publishPlan({ ...input, kind: 'nutrition' }).kind, 'nutrition');
});

