/** Synthetic local identity for development only.
 *  NOT a production auth provider. No email is sent. Tokens are returned to the
 *  caller so the loopback demo can exercise verification and reset.
 *  The only integration with the marketplace store is verifySession(token) ->
 *  {verified:true, subject} | null. Swap this module for a real provider later.
 */
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 32 };
const FAIL_LIMIT = 5;
const LOCK_MS = 15 * 60 * 1000;
export const SYNTHETIC_LOCAL_OPERATOR = Object.freeze({
  email: 'operator@local.test',
  password: 'local-operator-pass',
});

const fail = (message = 'Forbidden') => { throw new Error(message); };
const str = (value, max = 2000) => typeof value === 'string' && value.trim() && value.trim().length <= max ? value.trim() : fail('Invalid input');
const hash = (value) => createHash('sha256').update(value).digest('hex');

function hashPassword(password) {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('hex')}$${key.toString('hex')}`;
}
function verifyPassword(password, stored) {
  try {
    const [scheme, n, r, p, salt, digest] = String(stored || '').split('$');
    if (scheme !== 'scrypt') return false;
    const got = scryptSync(password, Buffer.from(salt, 'hex'), SCRYPT.keylen, { N: +n, r: +r, p: +p });
    const exp = Buffer.from(digest, 'hex');
    return got.length === exp.length && timingSafeEqual(got, exp);
  } catch { return false; }
}
function normalizeEmail(value) {
  const email = str(value, 254).toLowerCase();
  if (!/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) fail('Invalid email');
  return email;
}
function checkPassword(value) {
  if (typeof value !== 'string' || value.length < 10 || value.length > 200) fail('Invalid password');
  return value;
}

export function openLocalIdentity({ filename = ':memory:', now = () => Date.now(), sessionTtlMs = 6 * 60 * 60 * 1000, operators = [] } = {}) {
  if (typeof now !== 'function' || !Number.isSafeInteger(sessionTtlMs) || sessionTtlMs < 1000) fail('Invalid identity configuration');
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS auth_account(
      id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('customer','trainer','operator')),
      password_hash TEXT NOT NULL, subject TEXT UNIQUE NOT NULL,
      email_verified INTEGER NOT NULL CHECK(email_verified IN (0,1)),
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS auth_token(
      id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES auth_account(id),
      purpose TEXT NOT NULL CHECK(purpose IN ('verify-email','reset-password')),
      token_hash TEXT UNIQUE NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER);
    CREATE TABLE IF NOT EXISTS auth_session(
      token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES auth_account(id),
      csrf TEXT NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS auth_lock(email TEXT PRIMARY KEY, failures INTEGER NOT NULL, locked_until INTEGER NOT NULL);`);
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const tx = (fn) => { db.exec('BEGIN IMMEDIATE'); try { const v = fn(); db.exec('COMMIT'); return v; } catch (e) { db.exec('ROLLBACK'); throw e; } };
  const dummyHash = hashPassword('synthetic-dummy-password');

  function issueToken(accountId, purpose, ttl) {
    const raw = randomBytes(24).toString('hex');
    run('INSERT INTO auth_token(id,account_id,purpose,token_hash,expires_at) VALUES(?,?,?,?,?)', randomUUID(), accountId, purpose, hash(raw), now() + ttl);
    return raw;
  }
  function consumeToken(raw, purpose) {
    if (typeof raw !== 'string' || !/^[a-f0-9]{48}$/.test(raw)) fail('Invalid or expired token');
    const row = get('SELECT * FROM auth_token WHERE token_hash=? AND purpose=?', hash(raw), purpose);
    if (!row || row.used_at || row.expires_at <= now()) fail('Invalid or expired token');
    run('UPDATE auth_token SET used_at=? WHERE id=?', now(), row.id);
    return row;
  }
  function registerFailure(email) {
    const row = get('SELECT * FROM auth_lock WHERE email=?', email);
    const failures = (row?.failures || 0) + 1;
    const locked = failures >= FAIL_LIMIT ? now() + LOCK_MS : 0;
    if (row) run('UPDATE auth_lock SET failures=?, locked_until=? WHERE email=?', locked ? 0 : failures, locked, email);
    else run('INSERT INTO auth_lock(email,failures,locked_until) VALUES(?,?,?)', email, locked ? 0 : failures, locked);
  }
  function locked(email) {
    const row = get('SELECT locked_until FROM auth_lock WHERE email=?', email);
    return !!(row && row.locked_until > now());
  }
  function ensureOperator(spec) {
    const email = normalizeEmail(spec?.email);
    const password = checkPassword(spec?.password);
    const existing = get('SELECT * FROM auth_account WHERE email=?', email);
    if (existing && existing.role !== 'operator') fail('Invalid operator configuration');
    const passwordHash = hashPassword(password);
    if (existing) { run('UPDATE auth_account SET password_hash=?, email_verified=1, updated_at=? WHERE id=?', passwordHash, now(), existing.id); return existing.subject; }
    const id = randomUUID();
    const subject = 'local:' + id;
    run('INSERT INTO auth_account(id,email,role,password_hash,subject,email_verified,created_at,updated_at) VALUES(?,?,?,?,?,1,?,?)', id, email, 'operator', passwordHash, subject, now(), now());
    return subject;
  }
  for (const operator of operators) ensureOperator(operator);

  function signup({ email, password, role } = {}) {
    return tx(() => {
      const normalized = normalizeEmail(email);
      const secret = checkPassword(password);
      if (role !== 'customer' && role !== 'trainer') fail('Invalid input');
      if (get('SELECT id FROM auth_account WHERE email=?', normalized)) fail('Email already registered');
      const id = randomUUID();
      const subject = 'local:' + id;
      try {
        run('INSERT INTO auth_account(id,email,role,password_hash,subject,email_verified,created_at,updated_at) VALUES(?,?,?,?,?,0,?,?)', id, normalized, role, hashPassword(secret), subject, now(), now());
      } catch (e) { if (String(e.message).includes('UNIQUE')) fail('Email already registered'); throw e; }
      return { syntheticLocal: true, productionAuth: false, email: normalized, role, emailVerified: false, localDevToken: issueToken(id, 'verify-email', 24 * 60 * 60 * 1000) };
    });
  }
  function resendVerification({ email } = {}) {
    return tx(() => {
      const normalized = normalizeEmail(email);
      const account = get('SELECT * FROM auth_account WHERE email=?', normalized);
      if (!account || account.email_verified || account.role === 'operator') return { ok: true, syntheticLocal: true, localDevToken: null };
      return { ok: true, syntheticLocal: true, localDevToken: issueToken(account.id, 'verify-email', 24 * 60 * 60 * 1000) };
    });
  }
  function verifyEmail({ token } = {}) {
    return tx(() => {
      const row = consumeToken(token, 'verify-email');
      run('UPDATE auth_account SET email_verified=1, updated_at=? WHERE id=?', now(), row.account_id);
      return { ok: true, emailVerified: true };
    });
  }
  function login({ email, password } = {}) {
    const normalized = normalizeEmail(email);
    if (locked(normalized)) fail('Too many attempts');
    const account = get('SELECT * FROM auth_account WHERE email=?', normalized);
    const candidate = typeof password === 'string' && password.length <= 200 ? password : '';
    const ok = !!account && candidate.length >= 10 && verifyPassword(candidate, account.password_hash);
    if (!account && candidate.length >= 10) verifyPassword(candidate, dummyHash);
    if (!ok) {
      tx(() => registerFailure(normalized));
      if (locked(normalized)) fail('Too many attempts');
      fail('Invalid email or password');
    }
    if (!account.email_verified) fail('Email not verified');
    return tx(() => {
      run('DELETE FROM auth_lock WHERE email=?', normalized);
      const token = randomBytes(24).toString('hex');
      const csrf = randomBytes(24).toString('hex');
      const expires = now() + sessionTtlMs;
      run('INSERT INTO auth_session(token_hash,account_id,csrf,expires_at,created_at) VALUES(?,?,?,?,?)', hash(token), account.id, csrf, expires, now());
      return { token, csrf, expires, role: account.role, email: account.email, subject: account.subject, syntheticLocal: true };
    });
  }
  function requestReset({ email } = {}) {
    return tx(() => {
      const normalized = normalizeEmail(email);
      const account = get('SELECT * FROM auth_account WHERE email=?', normalized);
      if (!account) return { ok: true, syntheticLocal: true, localDevToken: null };
      return { ok: true, syntheticLocal: true, localDevToken: issueToken(account.id, 'reset-password', 60 * 60 * 1000) };
    });
  }
  function resetPassword({ token, password } = {}) {
    return tx(() => {
      const row = consumeToken(token, 'reset-password');
      const secret = checkPassword(password);
      run('UPDATE auth_account SET password_hash=?, updated_at=? WHERE id=?', hashPassword(secret), now(), row.account_id);
      run('UPDATE auth_session SET revoked_at=? WHERE account_id=? AND revoked_at IS NULL', now(), row.account_id);
      return { ok: true };
    });
  }
  function readSession(token) {
    if (typeof token !== 'string' || !/^[a-f0-9]{48}$/.test(token)) return null;
    const row = get(`SELECT s.expires_at,s.revoked_at,s.csrf,a.subject,a.role,a.email,a.email_verified
      FROM auth_session s JOIN auth_account a ON a.id=s.account_id WHERE s.token_hash=?`, hash(token));
    if (!row || row.revoked_at || row.expires_at <= now()) return null;
    return { csrf: row.csrf, subject: row.subject, role: row.role, email: row.email, verified: row.email_verified === 1, expires: row.expires_at };
  }
  function verifySession(token) {
    const session = readSession(token);
    return session ? { verified: true, subject: session.subject } : null;
  }
  function logout(token) {
    if (typeof token !== 'string') return { ok: true };
    run('UPDATE auth_session SET revoked_at=? WHERE token_hash=? AND revoked_at IS NULL', now(), hash(token));
    return { ok: true };
  }
  function logoutEverywhere(token) {
    return tx(() => {
      if (typeof token !== 'string') return { ok: true };
      const row = get('SELECT account_id FROM auth_session WHERE token_hash=?', hash(token));
      if (!row) return { ok: true };
      run('UPDATE auth_session SET revoked_at=? WHERE account_id=? AND revoked_at IS NULL', now(), row.account_id);
      return { ok: true };
    });
  }
  function operatorSubjects() {
    return all("SELECT subject FROM auth_account WHERE role='operator' ORDER BY email").map((row) => row.subject);
  }
  return Object.freeze({
    signup, resendVerification, verifyEmail, login, requestReset, resetPassword,
    readSession, verifySession, logout, logoutEverywhere, operatorSubjects,
    close: () => db.close(),
  });
}
