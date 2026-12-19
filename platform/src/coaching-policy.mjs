// Phase 0 domain reference. Server must resolve actors, roles, and relationships
// from trusted records on every request; never accept them from request bodies.
export const actions = Object.freeze({
  'workspace.read': ['client', 'trainer'],
  'plan.publish': ['trainer'],
  'workout.log': ['client'],
  'meal.upload': ['client'],
  'meal.review': ['trainer'],
  'message.send': ['client', 'trainer'],
  'supplement.suggest': ['trainer'],
  'progress.log': ['client'],
  'progress.review': ['trainer'],
});

export function canAccess(actor, relationship, action, resource = {}) {
  if (!actor?.id || !relationship?.id || !Object.hasOwn(actions, action)) return false;
  if (relationship.status !== 'active' || !relationship.clientId || !relationship.trainerId || relationship.clientId === relationship.trainerId) return false;
  if (resource.relationshipId !== relationship.id) return false;
  const role = actor.id === relationship.clientId ? 'client' : actor.id === relationship.trainerId ? 'trainer' : null;
  if (!role || !Array.isArray(actor.roles) || !actor.roles.includes(role) || !actions[action].includes(role)) return false;
  if (role === 'trainer' && actor.verified !== true) return false;
  if (action === 'supplement.suggest' && actor.scopes?.includes('general-supplement-education') !== true) return false;
  return true;
}

export function nextRelationshipStatus(current, event) {
  const transitions = { requested: { accept: 'accepted', decline: 'declined', cancel: 'ended' }, accepted: { activate: 'active', cancel: 'ended' }, active: { suspend: 'suspended', end: 'ended' }, suspended: { resume: 'active', end: 'ended' }, declined: {}, ended: {} };
  if (!Object.hasOwn(transitions, current) || !Object.hasOwn(transitions[current], event)) throw new Error('Invalid relationship transition');
  return transitions[current][event];
}

export function publishPlan({ actor, relationship, prior, expectedVersion, kind, items, now }) {
  if (!canAccess(actor, relationship, 'plan.publish', { relationshipId: relationship?.id })) throw new Error('Forbidden');
  if (!['workout', 'nutrition'].includes(kind) || !Array.isArray(items) || items.length === 0 || items.length > 100 || !items.every(i => typeof i === 'string' && i.trim().length > 0 && i.length <= 2000)) throw new Error('Invalid plan');
  if (kind === 'nutrition' && actor.scopes?.includes('general-nutrition') !== true) throw new Error('Nutrition scope required');
  if (prior && (prior.relationshipId !== relationship.id || prior.kind !== kind || !Number.isSafeInteger(prior.version) || prior.version < 1)) throw new Error('Invalid prior plan');
  const version = prior?.version ?? 0;
  if (expectedVersion !== version) throw new Error('Version conflict');
  if (typeof now !== 'string' || !Number.isFinite(Date.parse(now))) throw new Error('Invalid timestamp');
  return Object.freeze({ relationshipId: relationship.id, kind, version: version + 1, authorId: actor.id, items: Object.freeze(items.map(i => i.trim())), publishedAt: now });
}

