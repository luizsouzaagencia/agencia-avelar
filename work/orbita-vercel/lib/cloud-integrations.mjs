import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import shopAuth from './shopify-auth.cjs';

const services = ['facebook', 'instagram'];
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const validRevision = v => typeof v === 'string' && uuid.test(v);
const validId = v => typeof v === 'string' && /^\d{1,40}$/.test(v);
const validToken = v => typeof v === 'string' && /^[!-~]{1,8192}$/.test(v);
const exact = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj)
  && keys.length === Object.keys(obj).length && keys.every(key => Object.hasOwn(obj, key));
function fail(status, message) { throw Object.assign(new Error(message), {status}); }
const conflict = () => fail(409, 'A conexão mudou em outra aba. Atualize a página e tente novamente.');

const schema = `
  CREATE TABLE IF NOT EXISTS orbita.meta_connections (
    owner UUID NOT NULL REFERENCES orbita.accounts(id) ON DELETE CASCADE,
    channel TEXT NOT NULL CHECK (channel IN ('facebook','instagram')),
    remote_id TEXT NOT NULL,
    name TEXT NOT NULL,
    sealed_token BYTEA NOT NULL,
    revision UUID NOT NULL,
    verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (owner, channel)
  )`;

function validate(data) {
  const {action, service, revision, token, channels, ids, revisions} = data || {};
  if (action === 'status' && exact(data, ['action'])) return;
  if (action === 'discover' && exact(data, ['action','token']) && validToken(token)) return;
  if ((action === 'test' || action === 'disconnect') && exact(data, ['action','service','revision'])
      && services.includes(service) && validRevision(revision)) return;
  if (action === 'connect' && exact(data, ['action','channels','token','ids','revisions']) && validToken(token)
      && Array.isArray(channels) && channels.length >= 1 && channels.length <= services.length
      && new Set(channels).size === channels.length && channels.every(c => services.includes(c))
      && exact(ids, channels) && exact(revisions, channels)
      && channels.every(c => validId(ids[c]) && (revisions[c] === '' || validRevision(revisions[c])))) return;
  fail(400, 'Confira os dados da conexão e tente novamente.');
}

function loadConfig(raw) {
  let shop;
  try { shop = JSON.parse(raw); } catch { return {}; }
  if (!validRevision(shop?.owner)) return {};
  const valid = shopAuth.settings({SHOPIFY_STORE_DOMAIN:shop.domain, SHOPIFY_CLIENT_ID:shop.clientId,
    SHOPIFY_CLIENT_SECRET:shop.clientSecret});
  const configured = Boolean(valid && valid.domain === shop.domain);
  return {owner:shop.owner, shopify:{configured, domain:configured ? shop.domain : ''}};
}

// An independent IV per channel. An encrypted credential cannot be moved to a different account or page.
function seal(key, aad, token) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(aad);
  const content = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), content]);
}
function unseal(key, aad, sealed) {
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, sealed.subarray(0, 12));
    decipher.setAAD(aad);
    decipher.setAuthTag(sealed.subarray(12, 28));
    return Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]).toString('utf8');
  } catch {
    fail(503, 'Não foi possível abrir a credencial salva. Reconecte a conta da Meta.');
  }
}

export function createCloudIntegrations(raw, encodedKey, {transaction, discoverMeta}) {
  const {owner, shopify} = loadConfig(raw);
  const key = typeof encodedKey === 'string' ? Buffer.from(encodedKey.trim(), 'base64') : null;
  const aad = (service, id) => Buffer.from(JSON.stringify([owner, service, id]));
  let ready;
  async function init() {
    // Concurrent cold starts share the DDL lock. An interrupted migration can be retried.
    ready ??= transaction(async db => {
      await db.query('SELECT pg_advisory_xact_lock($1)', [1853030502]);
      await db.query(schema);
    }).catch(error => { ready = undefined; throw error; });
    return ready;
  }
  async function status(db) {
    const empty = () => ({configured:false, id:'', name:'', revision:'', verifiedAt:null});
    const result = {shopify, facebook:empty(), instagram:empty()};
    const {rows} = await db.query(`SELECT channel, remote_id, name, revision, verified_at
      FROM orbita.meta_connections WHERE owner=$1`, [owner]);
    for (const row of rows) {
      result[row.channel] = {configured:true, id:row.remote_id, name:row.name,
        revision:row.revision, verifiedAt:row.verified_at.toISOString()};
    }
    return result;
  }
  async function discover(token) {
    // discoverMeta emits only curated, local errors and safe identifiers, never Graph diagnostics.
    let found;
    try { found = await discoverMeta(token); }
    catch (error) {
      if ([400,403,408,429,502,504].includes(error?.status) && typeof error.message === 'string'
          && !error.message.includes(token)) fail(error.status, error.message);
      fail(502, 'Não foi possível consultar a Meta. Tente novamente.');
    }
    const pick = account => {
      if (!validId(account?.id) || typeof account.name !== 'string' || !account.name.trim()
          || account.name.includes(token) || account.id === token) fail(502, 'A Meta não confirmou os dados da conta.');
      return {id:account.id, name:account.name};
    };
    const result = {facebook:pick(found?.facebook), instagram:found.instagram ? pick(found.instagram) : null};
    if (!result.instagram && typeof found.notice === 'string' && !found.notice.includes(token)) result.notice = found.notice;
    return result;
  }
  async function save(db, channel, account, token, expected) {
    const values = [owner, channel, account.id, account.name, seal(key, aad(channel, account.id), token), randomUUID()];
    // Separate insert/update paths prevent a delayed reconnect from restoring a disconnected credential.
    const result = expected
      ? await db.query(`UPDATE orbita.meta_connections SET remote_id=$3, name=$4, sealed_token=$5,
          revision=$6, verified_at=now() WHERE owner=$1 AND channel=$2 AND revision=$7`, [...values, expected])
      : await db.query(`INSERT INTO orbita.meta_connections (owner, channel, remote_id, name, sealed_token, revision)
          VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (owner, channel) DO NOTHING`, values);
    if (result.rowCount !== 1) conflict();
  }

  return async function integrations(current, id, data) {
    async function verify(db) {
      const account = await current(db);
      if (!account || !validRevision(id) || account.id !== id) fail(401, 'Entre novamente no Órbita.');
      if (!owner) fail(503, 'O titular das integrações ainda precisa ser configurado.');
      if (owner !== id) fail(403, 'Somente o titular pode acessar as integrações.');
      if (key?.length !== 32 || key.toString('base64') !== encodedKey.trim())
        fail(503, 'A chave das conexões da Meta ainda precisa ser configurada.');
    }
    await verify();
    validate(data);
    const {action, service, revision, channels, ids, revisions} = data;
    await init();

    // Never hold a database connection or session lock while waiting for Graph.
    let token = data.token, found;
    if (action === 'test') {
      const {rows} = await transaction(db => db.query(`SELECT remote_id, sealed_token FROM orbita.meta_connections
        WHERE owner=$1 AND channel=$2 AND revision=$3`, [owner, service, revision]));
      if (!rows.length) conflict();
      token = unseal(key, aad(service, rows[0].remote_id), rows[0].sealed_token);
      found = await discover(token);
      if (found[service]?.id !== rows[0].remote_id)
        fail(409, found.notice && service === 'instagram' ? found.notice : 'A conta da Meta mudou. Reconecte a conta correta.');
    } else if (action === 'discover' || action === 'connect') {
      found = await discover(token);
      if (action === 'discover') {
        await verify();
        return found;
      }
      for (const channel of channels) {
        if (!found[channel]) fail(400, found.notice || 'A Meta não confirmou a conta selecionada.');
        if (found[channel].id !== ids[channel]) fail(409, 'A conta selecionada mudou. Verifique o token novamente.');
      }
    }

    return transaction(async db => {
      // The final session check runs on the same transaction and rolls back all changes on revocation.
      if (action === 'connect') {
        for (const channel of services) {
          if (channels.includes(channel)) await save(db, channel, found[channel], token, revisions[channel]);
        }
      } else if (action === 'test') {
        await save(db, service, found[service], token, revision);
      } else if (action === 'disconnect') {
        const deleted = await db.query(`DELETE FROM orbita.meta_connections
          WHERE owner=$1 AND channel=$2 AND revision=$3`, [owner, service, revision]);
        if (deleted.rowCount !== 1) conflict();
      }
      const result = await status(db);
      await verify(db);
      return result;
    });
  };
}
