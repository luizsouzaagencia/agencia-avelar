import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';

const derive = promisify(scrypt);
const scheme = 'scrypt:N=131072,r=8,p=1';
const params = { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 };
const sessionSeconds = 30 * 24 * 60 * 60;
const dummySalt = randomBytes(16);
const dummyVerifier = randomBytes(32);
let activeChecks = 0;

export const ACCOUNT_SCHEMA_SQL = `
  CREATE SCHEMA IF NOT EXISTS orbita;
  CREATE TABLE IF NOT EXISTS orbita.accounts (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    scheme TEXT NOT NULL,
    salt BYTEA NOT NULL,
    verifier BYTEA NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS orbita.sessions (
    token_hash TEXT PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES orbita.accounts(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sessions_expiry ON orbita.sessions (expires_at);
  CREATE TABLE IF NOT EXISTS orbita.auth_limits (
    bucket TEXT PRIMARY KEY,
    hits INTEGER NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
  );
  CREATE INDEX IF NOT EXISTS auth_limits_expiry ON orbita.auth_limits (expires_at);
`;

const sha256 = value => createHash('sha256').update(value).digest('hex');
const fail = (status, message, retryAfter) =>
  Object.assign(new Error(message), { status }, retryAfter ? { retryAfter } : {});
const issueCookie = (token, age) =>
  `__Host-orbita_session=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;

export function sessionKey(header) {
  const match = typeof header === 'string'
    && /(?:^|;\s*)__Host-orbita_session=([A-Za-z0-9_-]{43})(?:;|$)/.exec(header);
  return match ? sha256(match[1]) : null;
}

function credentials(data, registering) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw fail(400, 'Envie os dados da conta.');
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || /[\u0000-\u001f\u007f]/u.test(email)) {
    throw fail(400, 'Informe um e-mail válido.');
  }
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  if (registering && (!name || [...name].length > 100 || /[\u0000-\u001f\u007f]/u.test(name))) {
    throw fail(400, 'Informe um nome com até 100 caracteres.');
  }
  const password = data.password;
  if (typeof password !== 'string' || password.length > 256 || [...password].length < 12 || [...password].length > 128) {
    throw fail(400, 'Use uma senha de 12 a 128 caracteres.');
  }
  return { email, name, password };
}

function makePool(connectionString) {
  if (typeof connectionString !== 'string' || !connectionString.trim()) {
    throw fail(503, 'O banco de contas ainda precisa ser configurado.');
  }
  let url;
  try { url = new URL(connectionString); } catch { /* report an actionable error without the URL */ }
  if (!url || !['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) {
    throw fail(503, 'A conexão do banco de contas está configurada incorretamente.');
  }
  if (url.hostname.endsWith('.neon.tech')) url.searchParams.set('sslmode','verify-full');
  const pool = new pg.Pool({
    connectionString:url.toString(), max: 4, min: 0, idleTimeoutMillis: 5000, connectionTimeoutMillis: 8000,
    statement_timeout: 10000, allowExitOnIdle: true,
  });
  // On an idle socket error pg removes the disconnected client from the pool.
  pool.on('error', () => console.error('Órbita: conexão ociosa com o banco de contas interrompida.'));
  if (process.env.VERCEL) attachDatabasePool(pool);
  return pool;
}

function visibleError(error) {
  if (Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599) return error;
  if (['42P01', '3F000'].includes(error?.code)) return fail(503, 'O banco de contas ainda precisa ser inicializado.');
  return fail(503, 'O banco de contas está indisponível. Tente novamente em instantes.');
}

async function transaction(pool, fn) {
  const client = await pool.connect();
  let discard;
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch (rollbackError) { discard = rollbackError; }
    throw error;
  } finally { client.release(discard); }
}

export async function migrateCloudAccounts(connectionString = process.env.DATABASE_URL) {
  const pool = makePool(connectionString);
  try {
    await transaction(pool, async client => {
      await client.query('SELECT pg_advisory_xact_lock($1)', [1853030501]);
      await client.query(ACCOUNT_SCHEMA_SQL);
    });
  } catch (error) { throw visibleError(error); }
  finally { await pool.end(); }
}

async function increment(client, bucket, limit, windowSeconds = 600) {
  // The upsert serializes increments on one bucket across all function instances.
  // At the limit hits stops growing, while expires_at stays fixed to the original window.
  const { rows } = await client.query(`
    INSERT INTO orbita.auth_limits AS l (bucket, hits, expires_at)
      VALUES ($1, 1, now() + $3::integer * interval '1 second')
    ON CONFLICT (bucket) DO UPDATE SET
      hits = CASE WHEN l.expires_at <= now() THEN 1 ELSE LEAST(l.hits + 1, $2::integer + 1) END,
      expires_at = CASE WHEN l.expires_at <= now() THEN EXCLUDED.expires_at ELSE l.expires_at END
    RETURNING hits, GREATEST(1, ceil(extract(epoch FROM expires_at - now()))::integer) AS seconds
  `, [bucket, limit, windowSeconds]);
  return rows[0].hits > limit ? rows[0].seconds : 0;
}

async function throttle(pool, kind, email, address) {
  const accountBucket = kind + ':' + sha256(email);
  const network = 'source:' + sha256(typeof address === 'string' && address.trim() ? address.trim() : 'unknown');
  const retry = await transaction(pool, async client => {
    const sourceRetry = await increment(client, network, 80);
    if (sourceRetry) return sourceRetry;
    return increment(client, accountBucket, 8);
  });
  if (retry) throw fail(429, 'Muitas tentativas de acesso. Aguarde alguns minutos e tente novamente.', retry);
  if (randomInt(32) === 0) {
    // Limit each sweep and skip rows being changed by another request.
    for (const table of ['auth_limits', 'sessions']) {
      await pool.query(`DELETE FROM orbita.${table} WHERE ctid IN
        (SELECT ctid FROM orbita.${table} WHERE expires_at <= now()
         ORDER BY expires_at LIMIT 200 FOR UPDATE SKIP LOCKED)`);
    }
  }
  return accountBucket;
}

async function issue(client, account, oldHeader) {
  const token = randomBytes(32).toString('base64url');
  const oldKey = sessionKey(oldHeader);
  if (oldKey) await client.query('DELETE FROM orbita.sessions WHERE token_hash = $1', [oldKey]);
  await client.query(`
    INSERT INTO orbita.sessions (token_hash, account_id, expires_at)
    VALUES ($1, $2, now() + $3::integer * interval '1 second')`,
    [sha256(token), account.id, sessionSeconds]);
  return { account: { id: account.id, name: account.name, email: account.email }, cookie: issueCookie(token, sessionSeconds) };
}

export function openCloudAccounts(connectionString = process.env.DATABASE_URL) {
  const pool = makePool(connectionString);
  async function current(header, client = pool) {
    const key = sessionKey(header);
    if (!key) return null;
    try {
      const { rows } = await client.query(`
        SELECT a.id, a.name, a.email FROM orbita.sessions s
        JOIN orbita.accounts a ON a.id = s.account_id
        WHERE s.token_hash = $1 AND s.expires_at > clock_timestamp()
        ${client === pool ? '' : 'FOR SHARE OF s'}`, [key]);
      return rows[0] || null;
    } catch (error) { throw visibleError(error); }
  }

  async function authenticate(kind, raw, previousHeader, clientAddress) {
    if (kind !== 'login' && kind !== 'register') throw fail(400, 'Operação de conta inválida.');
    const registering = kind === 'register';
    const { name, email, password } = credentials(raw, registering);
    if (activeChecks >= 2) throw fail(429, 'O Órbita está verificando outros acessos. Tente novamente em instantes.', 2);
    activeChecks++;
    let encoded, computed, found;
    const duplicate = () => fail(409, 'Este e-mail já está cadastrado. Entre com sua senha.');
    try {
      const bucket = await throttle(pool, kind, email, clientAddress);
      const { rows } = await pool.query('SELECT id, name, email, scheme, salt, verifier FROM orbita.accounts WHERE email = $1', [email]);
      found = rows[0];
      if (registering && found) throw duplicate();
      const salt = registering ? randomBytes(16) : found?.salt || dummySalt;
      encoded = Buffer.from(password, 'utf8');
      computed = await derive(encoded, salt, 32, params);
      if (!registering) {
        const verifier = found?.verifier || dummyVerifier;
        const equal = verifier.length === computed.length && timingSafeEqual(verifier, computed);
        if (!found || found.scheme !== scheme || !equal) throw fail(401, 'E-mail ou senha incorretos.');
      }
      return await transaction(pool, async client => {
        const account = registering ? { id: randomUUID(), name, email } : found;
        if (registering) {
          const inserted = await client.query(`
            INSERT INTO orbita.accounts (id, name, email, scheme, salt, verifier)
            VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (email) DO NOTHING
          `, [account.id, name, email, scheme, salt, computed]);
          if (!inserted.rowCount) throw duplicate();
        }
        const session = await issue(client, account, previousHeader);
        await client.query('DELETE FROM orbita.auth_limits WHERE bucket = $1', [bucket]);
        return session;
      });
    } catch (error) { throw visibleError(error); }
    finally {
      encoded?.fill(0);
      computed?.fill(0);
      found?.verifier?.fill(0);
      activeChecks--;
    }
  }

  async function logout(header) {
    const key = sessionKey(header);
    try {
      if (key) await pool.query('DELETE FROM orbita.sessions WHERE token_hash = $1', [key]);
      return { account: null, cookie: issueCookie('', 0) };
    } catch (error) { throw visibleError(error); }
  }
  async function reserveAgent(accountId) {
    if (typeof accountId !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(accountId)) {
      throw fail(401, 'Entre na sua conta para usar os agentes.');
    }
    try {
      const retry = await increment(pool, 'agent:minute:' + accountId.toLowerCase(), 30, 60);
      if (retry) throw fail(429, 'Muitas chamadas aos agentes em sequência. Tente novamente em ' + retry + ' s.', retry);
    } catch (error) { throw visibleError(error); }
  }
  return { current, authenticate, logout, reserveAgent, transaction: fn => transaction(pool, fn), close: () => pool.end() };
}
