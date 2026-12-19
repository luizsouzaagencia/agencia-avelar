import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { migrateCloudAccounts, openCloudAccounts, sessionKey } from '../lib/cloud-accounts.mjs';

const url = process.env.ORBITA_TEST_DATABASE_URL;
const sha = value => createHash('sha256').update(value).digest('hex');
const hasStatus = code => error => error.status === code;
const cookieHeader = result => result.cookie.split(';')[0];

test('configuração e cookies inválidos têm resultados previsíveis', () => {
  assert.throws(() => openCloudAccounts(''), hasStatus(503));
  assert.throws(() => openCloudAccounts('arquivo-invalido'), hasStatus(503));
  assert.throws(() => openCloudAccounts('https://host.invalid'), hasStatus(503));
  assert.equal(sessionKey('orbita_session_43817=' + 'A'.repeat(43)), null);
  assert.equal(sessionKey('__Host-orbita_session=' + 'a'.repeat(44)), null);
  const token = 'a'.repeat(43);
  assert.equal(sessionKey('misc=42; __Host-orbita_session=' + token + '; tema=azul'), sha(token));
});

test('erros de conexão não expõem credenciais', async () => {
  const store = openCloudAccounts('postgresql://test:segredo-de-teste@127.0.0.1:1/none');
  try {
    await assert.rejects(store.current('__Host-orbita_session=' + 'Z'.repeat(43)), error =>
      error.status === 503 && !error.message.includes('segredo-de-teste'));
  } finally { await store.close(); }
});

test('cadastro, sessões e limites entre dois pools PostgreSQL', { skip: !url }, async t => {
  // Use a dedicated disposable local database. Never connect to a remote database from this test.
  const target = new URL(url);
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(target.hostname));
  assert.match(target.pathname, /^\/orbita_test(?:_[a-z0-9_]+)?$/);
  await Promise.all([migrateCloudAccounts(url), migrateCloudAccounts(url)]);
  const a = openCloudAccounts(url), b = openCloudAccounts(url);
  const sql = new Pool({ connectionString: url });
  const fixture = randomUUID();
  const email = fixture + '@example.test', unknown = fixture + '-other@example.test';
  const ip = 'fixture:' + fixture, otherIp = ip + '-other';
  const raw = { name: 'Lúcia', email, password: 'Acessar o meu painel 🌎' };
  const buckets = [ip, otherIp].map(x => 'source:' + sha(x));
  for (const address of [email, unknown]) {
    for (const kind of ['login', 'register']) buckets.push(kind + ':' + sha(address));
  }
  t.after(async () => {
    try {
      await sql.query('DELETE FROM orbita.accounts WHERE email IN ($1,$2)', [email, unknown]);
      await sql.query('DELETE FROM orbita.auth_limits WHERE bucket = ANY($1::text[])', [buckets]);
    } finally { await Promise.all([a.close(), b.close(), sql.end()]); }
  });
  let first, next;
  await t.test('registros simultâneos geram uma conta e uma única sessão', async () => {
    const results = await Promise.allSettled([
      a.authenticate('register', { ...raw, email: ' ' + email.toUpperCase() + ' ' }, '', ip),
      b.authenticate('register', raw, '', ip)
    ]);
    assert.deepEqual(results.map(r => r.status).sort(), ['fulfilled', 'rejected']);
    assert.equal(results.find(r => r.status === 'rejected').reason.status, 409);
    first = results.find(r => r.status === 'fulfilled').value;
    assert.equal(first.account.email, email);
    assert.deepEqual(Object.keys(first.account).sort(), ['email', 'id', 'name']);
    assert.match(first.cookie, /^__Host-orbita_session=[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000$/);
    assert.deepEqual(await b.current(cookieHeader(first)), first.account);
    const { rows } = await sql.query(`
      SELECT a.scheme, a.verifier, a.salt, s.token_hash FROM orbita.accounts a
      JOIN orbita.sessions s ON s.account_id = a.id WHERE a.id = $1`, [first.account.id]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].scheme, 'scrypt:N=131072,r=8,p=1');
    assert.equal(rows[0].verifier.length, 32);
    assert.equal(rows[0].salt.length, 16);
    assert.equal(rows[0].token_hash, sessionKey(first.cookie));
  });
  await t.test('rotação e logout valem em outras instâncias', async () => {
    await assert.rejects(b.authenticate('login', { ...raw, password: 'Senha incorreta 123!' }, cookieHeader(first), ip), hasStatus(401));
    assert.deepEqual(await a.current(cookieHeader(first)), first.account);
    next = await b.authenticate('login', raw, cookieHeader(first), ip);
    assert.notEqual(cookieHeader(next), cookieHeader(first));
    assert.deepEqual(await a.current(cookieHeader(next)), first.account);
    assert.equal(await b.current(cookieHeader(first)), null);
    const exited = await a.logout(cookieHeader(next));
    assert.equal(exited.account, null);
    assert.match(exited.cookie, /Secure; SameSite=Strict; Max-Age=0$/);
    assert.equal(await b.current(cookieHeader(next)), null);
  });
  await t.test('senha e nome seguem limites de caracteres Unicode', async () => {
    for (const password of ['😀'.repeat(11), '😀'.repeat(129)]) {
      await assert.rejects(a.authenticate('register', { ...raw, email: unknown, password }, '', ip), hasStatus(400));
    }
    await assert.rejects(a.authenticate('register', { ...raw, email: unknown, name: 'a'.repeat(101) }, '', ip), hasStatus(400));
    const user = await a.authenticate('register', { ...raw, email: unknown, password: '😀'.repeat(128) }, '', ip);
    assert.equal(user.account.email, unknown);
    await sql.query("UPDATE orbita.sessions SET expires_at = now() - interval '1 second' WHERE token_hash = $1", [sessionKey(user.cookie)]);
    assert.equal(await b.current(cookieHeader(user)), null);
  });
  await t.test('o limite por e-mail é compartilhado em endereços e instâncias diferentes', async () => {
    const key = 'register:' + sha(email);
    await sql.query('DELETE FROM orbita.auth_limits WHERE bucket = $1', [key]);
    for (let i = 0; i < 8; i++) {
      const targetStore = i % 2 ? a : b;
      await assert.rejects(targetStore.authenticate('register', raw, '', i % 2 ? ip : otherIp), hasStatus(409));
    }
    await assert.rejects(b.authenticate('register', raw, '', ip), e => e.status === 429 && e.retryAfter > 0 && e.retryAfter <= 600);
    await sql.query("UPDATE orbita.auth_limits SET expires_at = now() - interval '1 second' WHERE bucket = $1", [key]);
    await assert.rejects(a.authenticate('register', raw, '', otherIp), hasStatus(409));
  });
  await t.test('limite da origem é compartilhado entre e-mails e não bloqueia outra origem', async () => {
    await sql.query('UPDATE orbita.auth_limits SET hits = 79 WHERE bucket = $1', ['source:' + sha(ip)]);
    await assert.rejects(a.authenticate('register', raw, '', ip), hasStatus(409));
    await assert.rejects(b.authenticate('register', { ...raw, email: unknown }, '', ip), hasStatus(429));
    await assert.rejects(b.authenticate('register', { ...raw, email: unknown }, '', otherIp), hasStatus(409));
  });
  await t.test('o limite breve é atômico, independente por conta e reinicia após um minuto', async () => {
    const id = first.account.id;
    const userKey = 'agent:minute:' + id, oldKey = 'agent:account:' + id;
    buckets.push(userKey, oldKey);
    await assert.rejects(a.reserveAgent('não-é-uuid'), hasStatus(401));

    // A quota recorded by an older release must not delay the new minute window.
    await sql.query("INSERT INTO orbita.auth_limits (bucket,hits,expires_at) VALUES ($1,15,now() + interval '12 hours')", [oldKey]);
    for (let i = 0; i < 29; i++) await a.reserveAgent(id);
    const race = await Promise.allSettled([a.reserveAgent(id), b.reserveAgent(id)]);
    assert.deepEqual(race.map(r => r.status).sort(), ['fulfilled', 'rejected']);
    const blocked = race.find(r => r.status === 'rejected').reason;
    assert.equal(blocked.status, 429);
    assert.ok(blocked.retryAfter >= 1 && blocked.retryAfter <= 60);

    for (const other of [randomUUID(), randomUUID()]) {
      buckets.push('agent:minute:' + other);
      for (let i = 0; i < 30; i++) await b.reserveAgent(other);
    }
    await assert.rejects(b.reserveAgent(id), hasStatus(429));
    await sql.query("UPDATE orbita.auth_limits SET expires_at = now() - interval '1 second' WHERE bucket = $1", [userKey]);
    await b.reserveAgent(id);
    const refreshed = await sql.query("SELECT hits, expires_at > now() AND expires_at <= now() + interval '60 seconds' AS valid FROM orbita.auth_limits WHERE bucket = $1", [userKey]);
    assert.deepEqual(refreshed.rows[0], { hits: 1, valid: true });
  });
});
