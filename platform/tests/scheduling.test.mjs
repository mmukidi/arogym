import test from 'node:test';
import assert from 'node:assert/strict';
import { openMarketplaceStore, CONSENT_VERSION } from '../src/marketplace-store.mjs';
import { formatZoned, generateWindowSlots, localToUtcCandidates } from '../src/scheduling.mjs';

const now = '2026-12-16T12:00:00.000Z';
const future = '2027-12-16T12:00:00.000Z';
const identity = (token) => ['coach', 'coach-b', 'client', 'client-b', 'operator'].includes(token) ? { verified: true, subject: token } : null;
const profile = (slug) => ({ slug, name: 'Synthetic ' + slug, bio: 'Synthetic training profile', languages: ['Telugu', 'English'], goals: ['Strength'], formats: ['Online'], timeZone: 'America/New_York' });

function setup(t) {
  const store = openMarketplaceStore({ verifySession: identity, operatorSubjects: ['operator'], now: () => now });
  t.after(() => store.close());
  const { id } = store.submitProfile('coach', profile('coach'));
  store.reviewTrainer('operator', id, 'approved', { expires: future, evidence: 'synthetic-evidence', scopes: [] });
  return { store, id };
}

test('New York winter and summer offsets differ and the spring-forward gap is skipped', () => {
  const windows = [{ timeZone: 'America/New_York', weekday: 3, startMinute: 9 * 60, endMinute: 11 * 60 }];
  const winter = generateWindowSlots(windows, Date.parse('2026-01-07T00:00:00.000Z'), Date.parse('2026-01-08T00:00:00.000Z'));
  const summer = generateWindowSlots(windows, Date.parse('2026-07-01T00:00:00.000Z'), Date.parse('2026-07-02T00:00:00.000Z'));
  assert.equal(winter[0].start, '2026-01-07T14:00:00.000Z');
  assert.equal(summer[0].start, '2026-07-01T13:00:00.000Z');
  assert.equal(formatZoned(Date.parse(winter[0].start), 'America/New_York').hour, 9);
  assert.equal(formatZoned(Date.parse(summer[0].start), 'America/New_York').hour, 9);
  const gap = generateWindowSlots([{ timeZone: 'America/New_York', weekday: 0, startMinute: 60, endMinute: 240 }], Date.parse('2026-03-08T00:00:00.000Z'), Date.parse('2026-03-09T00:00:00.000Z'));
  const hours = gap.map((slot) => formatZoned(Date.parse(slot.start), 'America/New_York').hour);
  assert.equal(hours.includes(2), false);
  assert.equal(hours.includes(1), true);
  assert.equal(hours.includes(3), true);
  const repeated = generateWindowSlots([{ timeZone: 'America/New_York', weekday: 0, startMinute: 60, endMinute: 180 }], Date.parse('2026-11-01T00:00:00.000Z'), Date.parse('2026-11-02T00:00:00.000Z'));
  const oneThirties = repeated.filter((slot) => formatZoned(Date.parse(slot.start), 'America/New_York').hour === 1 && formatZoned(Date.parse(slot.start), 'America/New_York').minute === 30);
  assert.equal(oneThirties.length, 2);
  assert.equal(localToUtcCandidates({ year: 2026, month: 3, day: 8, hour: 2, minute: 30 }, 'America/New_York').length, 0);
});

test('booking rejects a second client, a non-slot and a trainer booking themselves', t => {
  const { store, id } = setup(t);
  const saved = store.setAvailability('coach', { timeZone: 'America/New_York', windows: [{ weekday: 3, startMinute: 9 * 60, endMinute: 11 * 60 }] });
  assert.equal(saved.dstSamples[0].winter, '2026-01-07T14:00:00.000Z');
  assert.equal(saved.dstSamples[0].summer, '2026-07-01T13:00:00.000Z');
  assert.equal(saved.windows[0].referenceUtcOffsetMinutes, -300);
  const start = '2026-12-16T14:00:00.000Z';
  assert.equal(store.openSlots(id).some((slot) => slot.start === start), true);
  assert.equal(store.directory({ available: true }).length, 1);
  const booked = store.requestConsult('client', { trainer: id, start });
  assert.equal(booked.state, 'requested');
  assert.throws(() => store.requestConsult('client-b', { trainer: id, start }), /Slot unavailable/);
  assert.throws(() => store.requestConsult('client', { trainer: id, start: '2026-12-16T14:15:00.000Z' }), /Invalid slot/);
  assert.throws(() => store.requestConsult('coach', { trainer: id, start: '2026-12-16T14:30:00.000Z' }), /Forbidden/);
  assert.throws(() => store.transitionConsult('coach-b', booked.id, 'confirm'), /Forbidden/);
  store.transitionConsult('coach', booked.id, 'confirm');
  store.transitionConsult('client', booked.id, 'cancel');
  assert.equal(store.requestConsult('client-b', { trainer: id, start }).state, 'requested');
  assert.throws(() => store.setAvailability('client', { timeZone: 'America/New_York', windows: [{ weekday: 3, startMinute: 540, endMinute: 600 }] }), /Forbidden/);
});
