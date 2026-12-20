import { randomUUID } from 'node:crypto';

/** Synthetic 30-minute consultation scheduling.
 *  Weekly windows are local wall-clock rules plus an IANA zone. Slot instants are
 *  computed from that zone (DST-aware). A reference UTC offset is stored beside
 *  the zone and is not used to place slots, so a spring-forward or fall-back does
 *  not silently shift later weeks. This is not a production calendar.
 */
const DAY = 86400000;
const SLOT = 30 * 60 * 1000;

function partsFormat(timeZone) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}
export function formatZoned(utcMs, timeZone) {
  const parts = Object.fromEntries(partsFormat(timeZone).formatToParts(new Date(utcMs)).filter((p) => p.type !== 'literal').map((p) => [p.type, p.value]));
  return { year: +parts.year, month: +parts.month, day: +parts.day, hour: parts.hour === '24' ? 0 : +parts.hour, minute: +parts.minute, second: +parts.second };
}
export function localToUtcCandidates(local, timeZone) {
  const { year, month, day, hour, minute } = local;
  const asUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const found = new Set();
  for (let offset = -14 * 60; offset <= 14 * 60; offset += 15) {
    const utc = asUtc - offset * 60000;
    const zoned = formatZoned(utc, timeZone);
    if (zoned.year === year && zoned.month === month && zoned.day === day && zoned.hour === hour && zoned.minute === minute && zoned.second === 0) found.add(utc);
  }
  return [...found].sort((a, b) => a - b);
}
function addDays(date, days) {
  const next = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
}
function eachLocalDate(timeZone, fromMs, toMs) {
  const start = formatZoned(fromMs - DAY, timeZone);
  const end = formatZoned(toMs + DAY, timeZone);
  const endKey = end.year * 10000 + end.month * 100 + end.day;
  const dates = [];
  let cursor = { year: start.year, month: start.month, day: start.day };
  for (let i = 0; i < 400; i += 1) {
    const weekday = new Date(Date.UTC(cursor.year, cursor.month - 1, cursor.day)).getUTCDay();
    dates.push({ ...cursor, weekday });
    if (cursor.year * 10000 + cursor.month * 100 + cursor.day >= endKey) break;
    cursor = addDays(cursor, 1);
  }
  return dates;
}
export function firstWeekdayInMonth(year, month, weekday) {
  const date = new Date(Date.UTC(year, month - 1, 1));
  while (date.getUTCDay() !== weekday) date.setUTCDate(date.getUTCDate() + 1);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), weekday };
}
function label(minute) { return String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0'); }
export function dstSamples(timeZone, windows) {
  return windows.map((window) => {
    const hour = Math.floor(window.startMinute / 60);
    const minute = window.startMinute % 60;
    const winter = firstWeekdayInMonth(2026, 1, window.weekday);
    const summer = firstWeekdayInMonth(2026, 7, window.weekday);
    const winterUtc = localToUtcCandidates({ ...winter, hour, minute }, timeZone)[0];
    const summerUtc = localToUtcCandidates({ ...summer, hour, minute }, timeZone)[0];
    return { weekday: window.weekday, localStart: label(window.startMinute), winter: winterUtc ? new Date(winterUtc).toISOString() : null, summer: summerUtc ? new Date(summerUtc).toISOString() : null };
  });
}
export function generateWindowSlots(windows, fromMs, toMs) {
  const slots = [];
  const seen = new Set();
  for (const window of windows) {
    for (const date of eachLocalDate(window.timeZone, fromMs, toMs)) {
      if (date.weekday !== window.weekday) continue;
      for (let minute = window.startMinute; minute + 30 <= window.endMinute; minute += 30) {
        const hour = Math.floor(minute / 60);
        for (const utc of localToUtcCandidates({ year: date.year, month: date.month, day: date.day, hour, minute: minute % 60 }, window.timeZone)) {
          if (utc < fromMs || utc >= toMs || seen.has(utc)) continue;
          seen.add(utc);
          slots.push({ start: new Date(utc).toISOString(), end: new Date(utc + SLOT).toISOString(), timeZone: window.timeZone });
        }
      }
    }
  }
  return slots.sort((a, b) => a.start < b.start ? -1 : 1);
}

export function installScheduling({ db, get, all, run, tx, time, actor, trainer, eligible, audit, zone, iso, fail }) {
  db.exec(`CREATE TABLE IF NOT EXISTS availability(
      id TEXT PRIMARY KEY, trainer TEXT NOT NULL REFERENCES trainer(id), time_zone TEXT NOT NULL,
      weekday INTEGER NOT NULL CHECK(weekday BETWEEN 0 AND 6),
      start_minute INTEGER NOT NULL CHECK(start_minute>=0 AND start_minute<1440),
      end_minute INTEGER NOT NULL CHECK(end_minute>start_minute AND end_minute<=1440 AND end_minute%30=0 AND start_minute%30=0),
      reference_utc_offset_minutes INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS consult(
      id TEXT PRIMARY KEY, trainer TEXT NOT NULL REFERENCES trainer(id), client TEXT NOT NULL REFERENCES account(id),
      start_at TEXT NOT NULL, end_at TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('requested','confirmed','declined','cancelled')),
      time_zone TEXT NOT NULL, created TEXT NOT NULL, CHECK(client<>trainer));
    CREATE UNIQUE INDEX IF NOT EXISTS one_open_consult ON consult(trainer, start_at) WHERE state IN ('requested','confirmed');`);
  const rowsFor = (id) => all('SELECT * FROM availability WHERE trainer=? ORDER BY weekday, start_minute', id);
  const asWindows = (rows) => rows.map((row) => ({ timeZone: row.time_zone, weekday: row.weekday, startMinute: row.start_minute, endMinute: row.end_minute, referenceUtcOffsetMinutes: row.reference_utc_offset_minutes }));
  function referenceOffset(timeZone, weekday, startMinute) {
    const from = Date.parse(time());
    const date = eachLocalDate(timeZone, from, from + 21 * DAY).find((item) => item.weekday === weekday);
    if (!date) return 0;
    const utc = localToUtcCandidates({ ...date, hour: Math.floor(startMinute / 60), minute: startMinute % 60 }, timeZone)[0];
    if (utc === undefined) return 0;
    return Math.round((Date.UTC(date.year, date.month - 1, date.day, Math.floor(startMinute / 60), startMinute % 60) - utc) / 60000);
  }
  function availabilityFor(id) {
    const rows = rowsFor(id);
    const windows = asWindows(rows);
    return { timeZone: rows[0]?.time_zone || null, windows, dstSamples: rows.length ? dstSamples(rows[0].time_zone, windows) : [] };
  }
  function setAvailability(token, { timeZone, windows } = {}) {
    return tx(() => {
      const a = actor(token);
      if (!eligible(trainer(a.id))) fail();
      const zoneName = zone(timeZone);
      if (!Array.isArray(windows) || windows.length < 1 || windows.length > 21) fail('Invalid availability');
      const clean = windows.map((window) => {
        const weekday = Number.isInteger(window.weekday) && window.weekday >= 0 && window.weekday <= 6 ? window.weekday : fail('Invalid availability');
        const startMinute = Number.isInteger(window.startMinute) ? window.startMinute : fail('Invalid availability');
        const endMinute = Number.isInteger(window.endMinute) ? window.endMinute : fail('Invalid availability');
        if (startMinute < 0 || endMinute > 1440 || endMinute - startMinute < 30 || startMinute % 30 || endMinute % 30) fail('Invalid availability');
        return { weekday, startMinute, endMinute };
      });
      const byDay = new Map();
      for (const window of clean) {
        for (const other of byDay.get(window.weekday) || []) if (window.startMinute < other.endMinute && other.startMinute < window.endMinute) fail('Invalid availability');
        byDay.set(window.weekday, [...(byDay.get(window.weekday) || []), window]);
      }
      run('DELETE FROM availability WHERE trainer=?', a.id);
      for (const window of clean) {
        run('INSERT INTO availability(id,trainer,time_zone,weekday,start_minute,end_minute,reference_utc_offset_minutes) VALUES(?,?,?,?,?,?,?)', randomUUID(), a.id, zoneName, window.weekday, window.startMinute, window.endMinute, referenceOffset(zoneName, window.weekday, window.startMinute));
      }
      audit(a, 'availability.set', a.id);
      return availabilityFor(a.id);
    });
  }
  function slotRange(range = {}) {
    const fromMs = Date.parse(range.from || time());
    const toMs = Date.parse(range.to || new Date(Date.parse(time()) + 14 * DAY).toISOString());
    if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs || toMs - fromMs > 31 * DAY) fail('Invalid slot');
    return [fromMs, toMs];
  }
  function openSlots(trainerId, range = {}) {
    const row = trainer(trainerId);
    if (!eligible(row)) return [];
    const windows = asWindows(rowsFor(row.id));
    if (!windows.length) return [];
    const [fromMs, toMs] = slotRange(range);
    const taken = new Set(all("SELECT start_at FROM consult WHERE trainer=? AND state IN ('requested','confirmed') AND start_at>=? AND start_at<?", row.id, new Date(fromMs).toISOString(), new Date(toMs).toISOString()).map((item) => item.start_at));
    return generateWindowSlots(windows, fromMs, toMs).filter((slot) => slot.start > time() && !taken.has(slot.start)).slice(0, 48);
  }
  function trainerIdsWithOpenSlots() {
    return all("SELECT DISTINCT trainer FROM availability").map((row) => row.trainer).filter((id) => openSlots(id).length > 0);
  }
  function requestConsult(token, { trainer: trainerId, start } = {}) {
    return tx(() => {
      const a = actor(token);
      const row = trainer(trainerId);
      if (!eligible(row) || a.id === row.id) fail();
      const startAt = iso(start);
      if (startAt <= time()) fail('Invalid slot');
      const windows = asWindows(rowsFor(row.id));
      const match = generateWindowSlots(windows, Date.parse(startAt), Date.parse(startAt) + SLOT).find((slot) => slot.start === startAt);
      if (!match) fail('Invalid slot');
      if (get("SELECT id FROM consult WHERE trainer=? AND state IN ('requested','confirmed') AND start_at<? AND end_at>?", row.id, match.end, match.start)) fail('Slot unavailable');
      const id = randomUUID();
      try {
        run("INSERT INTO consult(id,trainer,client,start_at,end_at,state,time_zone,created) VALUES(?,?,?,?,?,'requested',?,?)", id, row.id, a.id, match.start, match.end, match.timeZone, time());
      } catch (e) { if (String(e.message).includes('UNIQUE')) fail('Slot unavailable'); throw e; }
      audit(a, 'consult.request', id);
      return { id, state: 'requested', start: match.start, end: match.end };
    });
  }
  function transitionConsult(token, id, event) {
    return tx(() => {
      const a = actor(token);
      const row = get('SELECT * FROM consult WHERE id=?', id) || fail('Not found');
      let next;
      if (event === 'confirm' || event === 'decline') {
        if (row.state !== 'requested' || row.trainer !== a.id || !eligible(trainer(row.trainer))) fail();
        next = event === 'confirm' ? 'confirmed' : 'declined';
      } else if (event === 'cancel') {
        if (!['requested', 'confirmed'].includes(row.state) || (row.client !== a.id && row.trainer !== a.id)) fail();
        next = 'cancelled';
      } else fail('Invalid input');
      run('UPDATE consult SET state=? WHERE id=?', next, row.id);
      audit(a, 'consult.' + event, row.id);
      return { id: row.id, state: next };
    });
  }
  function myConsults(token) {
    const a = actor(token);
    return all('SELECT id,trainer,client,start_at,end_at,state,time_zone FROM consult WHERE client=? OR trainer=? ORDER BY start_at', a.id, a.id)
      .map((row) => ({ id: row.id, trainer: row.trainer, client: row.client, start: row.start_at, end: row.end_at, state: row.state, timeZone: row.time_zone }));
  }
  return { setAvailability, availabilityFor, openSlots, requestConsult, transitionConsult, myConsults, trainerIdsWithOpenSlots };
}
