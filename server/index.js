import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import {
  createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync, timingSafeEqual,
} from 'node:crypto';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import nodemailer from 'nodemailer';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dataDirectory = join(root, 'data');
const databaseFile = resolve(process.env.DATABASE_PATH || join(dataDirectory, 'maztro.sqlite'));
const port = Number(process.env.PORT || 4174);
const host = process.env.HOST || '127.0.0.1';
const collections = ['projects', 'team', 'leads', 'activities', 'followUps', 'notifications'];
const liveClients = new Set();
const loginAttempts = new Map();
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const INVITE_TTL_MS = 48 * 60 * 60 * 1000;
const META_CONFIG_KEY = 'meta_integration';
let metaEncryptionKeyPromise;
const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

await mkdir(dirname(databaseFile), { recursive: true });
const database = new DatabaseSync(databaseFile);
database.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS team (id TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS leads (id TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS activities (id TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS followUps (id TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS notifications (id TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS app_metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS auth_users (
    user_id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_salt TEXT,
    password_hash TEXT,
    status TEXT NOT NULL,
    invite_token_hash TEXT,
    invite_expires_at INTEGER,
    is_owner INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES auth_users(user_id) ON DELETE CASCADE
  );
`);

function readState() {
  const state = {};
  for (const collection of collections) {
    state[collection] = database
      .prepare(`SELECT data FROM ${collection} ORDER BY rowid`)
      .all()
      .map((row) => JSON.parse(row.data));
  }
  return state;
}

function isInitialized() {
  return Boolean(
    database.prepare('SELECT 1 FROM app_metadata WHERE key = ?').get('initialized'),
  );
}

function getRevision() {
  const row = database.prepare('SELECT value FROM app_metadata WHERE key = ?').get('revision');
  return Number(row?.value || 0);
}

function getCookie(request, name) {
  const cookies = request.headers.cookie || '';
  const entry = cookies.split(';').map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(`${name}=`));
  return entry ? entry.slice(name.length + 1) : null;
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function passwordDigest(password, salt) {
  return scryptSync(password, salt, 64).toString('hex');
}

function isSetupRequired() {
  return !database.prepare('SELECT 1 FROM auth_users LIMIT 1').get();
}

function createSession(response, userId) {
  const token = randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  database.prepare('DELETE FROM auth_sessions WHERE expires_at <= ?').run(Date.now());
  database.prepare('INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .run(hashToken(token), userId, expiresAt);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  response.setHeader('Set-Cookie', `maztro_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secure}`);
}

function clearSession(request, response) {
  const token = getCookie(request, 'maztro_session');
  if (token) database.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(hashToken(token));
  response.setHeader('Set-Cookie', 'maztro_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');
}

function getAuthenticatedUser(request) {
  const token = getCookie(request, 'maztro_session');
  if (!token) return null;
  const session = database.prepare(`
    SELECT s.user_id, u.email, u.is_owner
    FROM auth_sessions s JOIN auth_users u ON u.user_id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active'
  `).get(hashToken(token), Date.now());
  if (!session) return null;
  const member = readState().team.find((item) => item.id === session.user_id);
  if (!member || member.availability === 'Deactivated') {
    database.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(hashToken(token));
    return null;
  }
  return { id: session.user_id, email: session.email, isOwner: Boolean(session.is_owner), member };
}

function safeUser(user) {
  return { id: user.id, name: user.name, email: user.email, phone: user.phone, avatarInitials: user.avatarInitials };
}

function stateForUser(state, userId) {
  const member = state.team.find((item) => item.id === userId);
  if (!member) return { projects: [], team: [], leads: [], activities: [], followUps: [], notifications: [] };
  const projectIds = new Set(member.memberships.map((membership) => membership.projectId));
  const managedProjectIds = new Set(
    member.memberships
      .filter((membership) => membership.role === 'Admin' || membership.role === 'Team Leader')
      .map((membership) => membership.projectId)
  );
  const team = state.team
    .filter((item) => item.id === userId || item.memberships.some((membership) => managedProjectIds.has(membership.projectId)))
    .map((item) => ({
      ...item,
      memberships: item.memberships.filter((membership) =>
        item.id === userId
          ? projectIds.has(membership.projectId)
          : managedProjectIds.has(membership.projectId)
      ),
    }));
  const leads = state.leads.filter((lead) =>
    projectIds.has(lead.projectId) &&
    (managedProjectIds.has(lead.projectId) || lead.assignedToId === userId)
  );
  const personalLeadKeys = new Set(
    leads
      .filter((lead) => !managedProjectIds.has(lead.projectId))
      .map((lead) => `${lead.projectId}:${lead.id}`)
  );
  return {
    projects: state.projects.filter((project) => projectIds.has(project.id)),
    team,
    leads,
    activities: state.activities.filter((activity) =>
      projectIds.has(activity.projectId) &&
      (managedProjectIds.has(activity.projectId) || personalLeadKeys.has(`${activity.projectId}:${activity.leadId}`))
    ),
    followUps: state.followUps.filter((followUp) =>
      projectIds.has(followUp.projectId) &&
      (managedProjectIds.has(followUp.projectId) || followUp.assignedToId === userId)
    ),
    notifications: state.notifications.filter((notification) =>
      projectIds.has(notification.projectId) &&
      (managedProjectIds.has(notification.projectId) ||
        (notification.relatedLeadId && personalLeadKeys.has(`${notification.projectId}:${notification.relatedLeadId}`)))
    ),
  };
}

function hasProjectRole(userId, projectId, state, roles) {
  const member = state.team.find((item) => item.id === userId);
  return Boolean(member?.memberships.some((membership) =>
    membership.projectId === projectId && roles.includes(membership.role)
  ));
}

function canManageProject(user, projectId, currentState, nextState) {
  if (hasProjectRole(user.id, projectId, currentState, ['Admin', 'Team Leader'])) return true;
  const isNewProject = !currentState.projects.some((project) => project.id === projectId) &&
    nextState.projects.some((project) => project.id === projectId);
  const isAssignedAsNewProjectAdmin = nextState.team.some((member) =>
    member.id === user.id && member.memberships.some((membership) =>
      membership.projectId === projectId && membership.role === 'Admin'
    )
  );
  const canCreateFromExistingProject = currentState.team.some((member) =>
    member.id === user.id && member.memberships.some((membership) =>
      ['Admin', 'Team Leader'].includes(membership.role) &&
      currentState.projects.some((project) => project.id === membership.projectId)
    )
  );
  if (isNewProject && isAssignedAsNewProjectAdmin && canCreateFromExistingProject) return true;
  return Boolean(
    user.isOwner &&
    currentState.projects.length === 0 &&
    nextState.projects.some((project) => project.id === projectId) &&
    nextState.team.some((member) =>
      member.id === user.id && member.memberships.some((membership) =>
        membership.projectId === projectId && membership.role === 'Admin'
      )
    )
  );
}

function canManageMetaIntegration(user, state) {
  if (user.isOwner) return true;
  const member = state.team.find((item) => item.id === user.id);
  return Boolean(member?.memberships.some((membership) =>
    membership.role === 'Admin' && state.projects.some((project) => project.id === membership.projectId)
  ));
}

async function loadMetaEncryptionKey() {
  const configuredKey = process.env.META_CREDENTIALS_ENCRYPTION_KEY;
  if (configuredKey) {
    if (!/^[\da-f]{64}$/i.test(configuredKey)) {
      throw Object.assign(new Error('META_CREDENTIALS_ENCRYPTION_KEY must be 64 hexadecimal characters.'), { statusCode: 503 });
    }
    return Buffer.from(configuredKey, 'hex');
  }
  if (process.env.NODE_ENV === 'production') {
    throw Object.assign(new Error('Set META_CREDENTIALS_ENCRYPTION_KEY in the hosting environment before saving Meta credentials.'), { statusCode: 503 });
  }

  const keyFile = join(dataDirectory, 'meta-credentials.key');
  try {
    const key = await readFile(keyFile);
    if (key.length !== 32) {
      throw Object.assign(new Error('The local Meta encryption key file is invalid.'), { statusCode: 503 });
    }
    return key;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const key = randomBytes(32);
  try {
    await writeFile(keyFile, key, { flag: 'wx', mode: 0o600 });
    return key;
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const existingKey = await readFile(keyFile);
    if (existingKey.length !== 32) {
      throw Object.assign(new Error('The local Meta encryption key file is invalid.'), { statusCode: 503 });
    }
    return existingKey;
  }
}

function getMetaEncryptionKey() {
  if (!metaEncryptionKeyPromise) metaEncryptionKeyPromise = loadMetaEncryptionKey();
  return metaEncryptionKeyPromise;
}

async function readMetaIntegration() {
  const row = database.prepare('SELECT value FROM app_metadata WHERE key = ?').get(META_CONFIG_KEY);
  if (!row) {
    return {
      appId: '',
      appSecret: '',
      pageId: '',
      pageAccessToken: '',
      webhookVerifyToken: '',
      formMappings: [],
    };
  }

  try {
    const envelope = JSON.parse(row.value);
    if (envelope.version !== 1) throw new Error('Unsupported encrypted data version.');
    const decipher = createDecipheriv(
      'aes-256-gcm',
      await getMetaEncryptionKey(),
      Buffer.from(envelope.iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    return JSON.parse(plaintext);
  } catch (error) {
    throw Object.assign(
      new Error(`Could not decrypt saved Meta settings: ${error.message}`),
      { statusCode: 503 }
    );
  }
}

async function writeMetaIntegration(config) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', await getMetaEncryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(config), 'utf8'),
    cipher.final(),
  ]);
  const envelope = {
    version: 1,
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64'),
  };
  database.prepare('INSERT OR REPLACE INTO app_metadata (key, value) VALUES (?, ?)')
    .run(META_CONFIG_KEY, JSON.stringify(envelope));
}

function authorizeStateChanges(user, currentState, nextState) {
  const assertProjectMember = (projectId, collection) => {
    if (!currentState.team.find((member) =>
      member.id === user.id && member.memberships.some((membership) => membership.projectId === projectId)
    ) && !canManageProject(user, projectId, currentState, nextState)) {
      throw Object.assign(new Error(`You do not have access to change ${collection} in this project.`), { statusCode: 403 });
    }
  };
  const requireManager = (projectId, collection) => {
    if (!canManageProject(user, projectId, currentState, nextState)) {
      throw Object.assign(new Error(`Only a project admin or team leader can change ${collection}.`), { statusCode: 403 });
    }
  };
  const changes = (before, after) => {
    const oldItems = new Map(before.map((item) => [item.id, item]));
    const newItems = new Map(after.map((item) => [item.id, item]));
    return [...new Set([...oldItems.keys(), ...newItems.keys()])]
      .filter((id) => JSON.stringify(oldItems.get(id)) !== JSON.stringify(newItems.get(id)))
      .map((id) => ({ before: oldItems.get(id), after: newItems.get(id) }));
  };

  for (const { before, after } of changes(currentState.projects, nextState.projects)) {
    const projectId = after?.id || before.id;
    if (after && !before && !canManageProject(user, projectId, currentState, nextState)) {
      throw Object.assign(new Error('Only a project admin or team leader can create a project.'), { statusCode: 403 });
    }
    if (before && !hasProjectRole(user.id, projectId, currentState, ['Admin'])) {
      throw Object.assign(new Error('Only a project admin can change project settings.'), { statusCode: 403 });
    }
  }

  for (const { before, after } of changes(currentState.team, nextState.team)) {
    const beforeMemberships = new Map((before?.memberships || []).map((membership) => [membership.projectId, membership.role]));
    const afterMemberships = new Map((after?.memberships || []).map((membership) => [membership.projectId, membership.role]));
    const allProjectIds = new Set([...beforeMemberships.keys(), ...afterMemberships.keys()]);
    const changedProjectIds = [...allProjectIds].filter((projectId) =>
      beforeMemberships.get(projectId) !== afterMemberships.get(projectId)
    );
    const projectIds = changedProjectIds.length
      ? changedProjectIds
      : [...allProjectIds];
    if (projectIds.length === 0 && !user.isOwner) {
      throw Object.assign(new Error('Only a project admin can manage team accounts.'), { statusCode: 403 });
    }
    for (const projectId of projectIds) requireManager(projectId, 'team members');
  }

  for (const { before, after } of changes(currentState.leads, nextState.leads)) {
    const projectId = after?.projectId || before.projectId;
    assertProjectMember(projectId, 'leads');
    const manager = canManageProject(user, projectId, currentState, nextState);
    const creatingOwnLead = !before && after?.assignedToId === user.id;
    if (!manager && !creatingOwnLead &&
      (!before || before.assignedToId !== user.id || !after || after.assignedToId !== user.id)) {
      throw Object.assign(new Error('Sales executives can only update leads assigned to them.'), { statusCode: 403 });
    }
  }

  for (const { before, after } of changes(currentState.activities, nextState.activities)) {
    const projectId = after?.projectId || before.projectId;
    assertProjectMember(projectId, 'activity');
    const lead = currentState.leads.find((item) => item.id === (after?.leadId || before.leadId));
    if (!canManageProject(user, projectId, currentState, nextState) && lead?.assignedToId !== user.id) {
      throw Object.assign(new Error('You can only add activity to leads assigned to you.'), { statusCode: 403 });
    }
  }

  for (const { before, after } of changes(currentState.followUps, nextState.followUps)) {
    const projectId = after?.projectId || before.projectId;
    assertProjectMember(projectId, 'follow-ups');
    if (!canManageProject(user, projectId, currentState, nextState) &&
      (after?.assignedToId !== user.id || (before && before.assignedToId !== user.id))) {
      throw Object.assign(new Error('You can only manage follow-ups assigned to you.'), { statusCode: 403 });
    }
  }

  for (const { before, after } of changes(currentState.notifications, nextState.notifications)) {
    const projectId = after?.projectId || before.projectId;
    assertProjectMember(projectId, 'notifications');
  }
}

function validateState(state, label) {
  for (const collection of collections) {
    if (!Array.isArray(state?.[collection])) {
      throw new TypeError(`Expected "${collection}" to be an array in ${label}.`);
    }
    const ids = new Set();
    for (const item of state[collection]) {
      if (!item || typeof item.id !== 'string' || item.id.length === 0) {
        throw new TypeError(`Every item in "${collection}" must have a non-empty string id.`);
      }
      if (ids.has(item.id)) throw new TypeError(`Duplicate id "${item.id}" in "${collection}".`);
      ids.add(item.id);
    }
  }
}

function mergeCollection(base, submitted, latest) {
  const baseById = new Map(base.map((item) => [item.id, item]));
  const submittedById = new Map(submitted.map((item) => [item.id, item]));
  const latestById = new Map(latest.map((item) => [item.id, item]));
  const merged = [];

  for (const item of submitted) {
    if (!baseById.has(item.id)) {
      merged.push(latestById.get(item.id) || item);
    } else if (JSON.stringify(item) !== JSON.stringify(baseById.get(item.id))) {
      merged.push(item);
    } else if (latestById.has(item.id)) {
      merged.push(latestById.get(item.id));
    }
  }

  for (const item of latest) {
    if (!baseById.has(item.id) && !submittedById.has(item.id)) merged.push(item);
  }
  return merged;
}

function mergeState(base, submitted, latest) {
  const merged = Object.fromEntries(
    collections.map((collection) => [
      collection,
      mergeCollection(base[collection], submitted[collection], latest[collection]),
    ]),
  );
  const baseById = new Map(base.team.map((member) => [member.id, member]));
  const submittedById = new Map(submitted.team.map((member) => [member.id, member]));
  const latestById = new Map(latest.team.map((member) => [member.id, member]));
  for (const member of merged.team) {
    const baseMember = baseById.get(member.id);
    const submittedMember = submittedById.get(member.id);
    const latestMember = latestById.get(member.id);
    if (!baseMember || !submittedMember || !latestMember ||
      JSON.stringify(baseMember) === JSON.stringify(submittedMember)) continue;
    const knownProjects = new Set(baseMember.memberships.map((membership) => membership.projectId));
    const submittedProjects = new Set(submittedMember.memberships.map((membership) => membership.projectId));
    member.memberships = [
      ...member.memberships,
      ...latestMember.memberships.filter((membership) =>
        !knownProjects.has(membership.projectId) && !submittedProjects.has(membership.projectId)
      ),
    ];
  }
  return merged;
}

function writeState(state, baseState, actor = null, beforeCommit = null) {
  validateState(state, 'request');
  if (baseState !== undefined) validateState(baseState, 'base state');

  database.exec('BEGIN IMMEDIATE');
  try {
    const currentState = readState();
    const initialized = isInitialized();
    const nextState = initialized && baseState
      ? mergeState(baseState, state, currentState)
      : state;
    if (actor) authorizeStateChanges(actor, currentState, nextState);

    if (initialized && JSON.stringify(currentState) === JSON.stringify(nextState)) {
      beforeCommit?.();
      database.exec('COMMIT');
      return { data: currentState, revision: getRevision(), changed: false };
    }

    for (const collection of collections) {
      database.exec(`DELETE FROM ${collection}`);
      const insert = database.prepare(`INSERT INTO ${collection} (id, data) VALUES (?, ?)`);
      for (const item of nextState[collection]) {
        insert.run(item.id, JSON.stringify(item));
      }
    }
    database
      .prepare('INSERT OR REPLACE INTO app_metadata (key, value) VALUES (?, ?)')
      .run('initialized', 'true');
    const revision = getRevision() + 1;
    database
      .prepare('INSERT OR REPLACE INTO app_metadata (key, value) VALUES (?, ?)')
      .run('revision', String(revision));
    beforeCommit?.();
    database.exec('COMMIT');
    return { data: readState(), revision, changed: true };
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

function broadcastState(excludedClientId) {
  const state = readState();
  const revision = getRevision();
  for (const client of liveClients) {
    if (client.id !== excludedClientId) {
      const message = `data: ${JSON.stringify({ data: stateForUser(state, client.userId), revision })}\n\n`;
      client.response.write(message);
    }
  }
}

async function readRequestBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 10 * 1024 * 1024) {
      throw Object.assign(new Error('Request body exceeds 10 MB.'), { statusCode: 413 });
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  response.end(JSON.stringify(body));
}

function validEmail(value) {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 12) {
    throw Object.assign(new Error('Password must be at least 12 characters.'), { statusCode: 400 });
  }
}

function createPasswordRecord(password) {
  validatePassword(password);
  const salt = randomBytes(16).toString('hex');
  return { salt, digest: passwordDigest(password, salt) };
}

function comparePassword(password, salt, digest) {
  if (typeof password !== 'string' || !salt || !digest) return false;
  const expected = Buffer.from(digest, 'hex');
  const actual = Buffer.from(passwordDigest(password, salt), 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function getInviteUrl(request, token) {
  const configuredUrl = process.env.APP_URL;
  const origin = configuredUrl || request.headers.origin;
  if (!origin) throw Object.assign(new Error('Set APP_URL to the deployed CRM URL before creating invites.'), { statusCode: 500 });
  let url;
  try {
    url = new URL(origin);
  } catch {
    throw Object.assign(new Error('APP_URL must be a valid http(s) URL.'), { statusCode: 500 });
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw Object.assign(new Error('APP_URL must use http or https.'), { statusCode: 500 });
  }
  url.pathname = '/';
  url.search = '';
  url.hash = '';
  url.searchParams.set('invite', token);
  return url.toString();
}

async function sendInvitationEmail(email, inviteUrl) {
  const hostName = process.env.SMTP_HOST;
  const from = process.env.SMTP_FROM;
  if (!hostName || !from) {
    return { emailSent: false, emailError: 'SMTP is not configured; copy and share the invite link manually.' };
  }

  const portNumber = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: hostName,
    port: portNumber,
    secure: process.env.SMTP_SECURE === 'true' || portNumber === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' }
      : undefined,
  });
  try {
    await transporter.sendMail({
      from,
      to: email,
      subject: 'You are invited to join Maztro CRM',
      text: `You have been invited to join Maztro CRM. Set your password using this one-time link (expires in 48 hours): ${inviteUrl}`,
      html: `<p>You have been invited to join Maztro CRM.</p><p><a href="${inviteUrl}">Accept invitation and set your password</a></p><p>This one-time link expires in 48 hours.</p>`,
    });
    return { emailSent: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Email delivery failed.';
    return { emailSent: false, emailError: `Invitation created, but email delivery failed: ${message}` };
  }
}

async function serveStatic(pathname, response) {
  const dist = join(root, 'dist');
  const requestedPath = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
  const file = resolve(dist, `.${requestedPath}`);
  if (!file.startsWith(`${dist}${sep}`) && file !== join(dist, 'index.html')) {
    sendJson(response, 403, { error: 'Forbidden.' });
    return;
  }
  const target = existsSync(file) && (await stat(file)).isFile() ? file : join(dist, 'index.html');
  if (!existsSync(join(dist, 'index.html'))) {
    sendJson(response, 404, { error: 'Built frontend not found. Run npm run build first.' });
    return;
  }
  response.writeHead(200, {
    'content-type': mimeTypes[extname(target)] || 'application/octet-stream',
  });
  createReadStream(target).pipe(response);
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);

  if (url.pathname === '/api/health' && request.method === 'GET') {
    sendJson(response, 200, { status: 'ok', database: 'sqlite' });
    return;
  }
  if (url.pathname === '/api/admin/reset-all' && request.method === 'POST') {
    const configuredToken = process.env.DATA_RESET_TOKEN;
    const suppliedToken = request.headers['x-reset-token'];
    if (!configuredToken || typeof suppliedToken !== 'string' ||
      suppliedToken.length !== configuredToken.length ||
      !timingSafeEqual(Buffer.from(suppliedToken), Buffer.from(configuredToken))) {
      sendJson(response, 403, { error: 'Reset access denied.' });
      return;
    }
    try {
      database.exec('BEGIN');
      database.exec('DELETE FROM auth_sessions');
      database.exec('DELETE FROM auth_users');
      database.exec('DELETE FROM app_metadata');
      for (const collection of collections) database.exec(`DELETE FROM ${collection}`);
      database.exec('COMMIT');
      sendJson(response, 200, { cleared: true });
    } catch (error) {
      try { database.exec('ROLLBACK'); } catch {}
      sendJson(response, 500, { error: 'Could not clear the CRM database.' });
    }
    return;
  }
  if (url.pathname === '/api/auth/session' && request.method === 'GET') {
    const user = getAuthenticatedUser(request);
    sendJson(response, 200, user
      ? { authenticated: true, setupRequired: false, user: safeUser(user.member) }
      : { authenticated: false, setupRequired: isSetupRequired() });
    return;
  }
  if (url.pathname === '/api/auth/bootstrap' && request.method === 'POST') {
    try {
      if (!isSetupRequired()) {
        sendJson(response, 409, { error: 'The CRM already has an account. Sign in instead.' });
        return;
      }
      const body = await readRequestBody(request);
      if (!body || typeof body.name !== 'string' || !body.name.trim() ||
        !validEmail(body.email) || typeof body.phone !== 'string' || !body.phone.trim()) {
        sendJson(response, 400, { error: 'Enter a name, valid email, and phone number.' });
        return;
      }
      const email = body.email.trim().toLowerCase();
      const state = readState();
      if (state.team.some((member) => member.email.toLowerCase() === email)) {
        sendJson(response, 409, { error: 'That email is already in the team.' });
        return;
      }
      const userId = `tm-${randomBytes(16).toString('hex')}`;
      const password = createPasswordRecord(body.password);
      const member = {
        id: userId,
        name: body.name.trim(),
        email,
        phone: body.phone.trim(),
        availability: 'Active',
        memberships: [],
        avatarInitials: body.name.trim().split(/\s+/).map((part) => part[0]).join('').toUpperCase().slice(0, 2) || 'WA',
        targetMonthly: 0,
        joinedDate: new Date().toISOString().slice(0, 10),
      };
      writeState({ ...state, team: [...state.team, member] }, state, null, () => {
        database.prepare(`
          INSERT INTO auth_users (user_id, email, password_salt, password_hash, status, is_owner)
          VALUES (?, ?, ?, ?, 'active', 1)
        `).run(userId, email, password.salt, password.digest);
      });
      createSession(response, userId);
      sendJson(response, 201, { authenticated: true, user: safeUser(member) });
    } catch (error) {
      sendJson(response, error.statusCode || 400, { error: error.message || 'Could not create the first admin account.' });
    }
    return;
  }
  if (url.pathname === '/api/auth/login' && request.method === 'POST') {
    try {
      const address = request.socket.remoteAddress || 'unknown';
      const now = Date.now();
      const attempts = loginAttempts.get(address);
      if (attempts && now - attempts.startedAt < 15 * 60 * 1000 && attempts.count >= 10) {
        sendJson(response, 429, { error: 'Too many sign-in attempts. Try again in 15 minutes.' });
        return;
      }
      const body = await readRequestBody(request);
      const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      const account = database.prepare(`
        SELECT user_id, password_salt, password_hash
        FROM auth_users WHERE email = ? AND status = 'active'
      `).get(email);
      if (!account || !comparePassword(body.password, account.password_salt, account.password_hash)) {
        const nextAttempts = attempts && now - attempts.startedAt < 15 * 60 * 1000
          ? { startedAt: attempts.startedAt, count: attempts.count + 1 }
          : { startedAt: now, count: 1 };
        loginAttempts.set(address, nextAttempts);
        sendJson(response, 401, { error: 'Email or password is incorrect.' });
        return;
      }
      loginAttempts.delete(address);
      const member = readState().team.find((item) => item.id === account.user_id);
      if (!member || member.availability === 'Deactivated') {
        sendJson(response, 401, { error: 'This team account is disabled.' });
        return;
      }
      createSession(response, account.user_id);
      sendJson(response, 200, { authenticated: true, user: safeUser(member) });
    } catch (error) {
      sendJson(response, error.statusCode || 400, { error: error.message || 'Could not sign in.' });
    }
    return;
  }
  if (url.pathname === '/api/auth/logout' && request.method === 'POST') {
    clearSession(request, response);
    sendJson(response, 200, { authenticated: false });
    return;
  }
  if (url.pathname === '/api/auth/invitation' && request.method === 'GET') {
    const token = url.searchParams.get('token') || '';
    const invite = database.prepare(`
      SELECT email FROM auth_users
      WHERE invite_token_hash = ? AND status = 'pending' AND invite_expires_at > ?
    `).get(hashToken(token), Date.now());
    if (!invite) {
      sendJson(response, 404, { error: 'This invitation is invalid or has expired.' });
      return;
    }
    sendJson(response, 200, { email: invite.email });
    return;
  }
  if (url.pathname === '/api/auth/accept-invite' && request.method === 'POST') {
    try {
      const body = await readRequestBody(request);
      const token = typeof body?.token === 'string' ? body.token : '';
      const invite = database.prepare(`
        SELECT user_id, email FROM auth_users
        WHERE invite_token_hash = ? AND status = 'pending' AND invite_expires_at > ?
      `).get(hashToken(token), Date.now());
      if (!invite) {
        sendJson(response, 400, { error: 'This invitation is invalid or has expired.' });
        return;
      }
      const member = readState().team.find((item) => item.id === invite.user_id);
      if (!member || member.availability === 'Deactivated') {
        sendJson(response, 400, { error: 'This invited team account is no longer active.' });
        return;
      }
      const password = createPasswordRecord(body.password);
      database.prepare(`
        UPDATE auth_users SET password_salt = ?, password_hash = ?, status = 'active',
          invite_token_hash = NULL, invite_expires_at = NULL
        WHERE user_id = ?
      `).run(password.salt, password.digest, invite.user_id);
      createSession(response, invite.user_id);
      sendJson(response, 200, { authenticated: true, user: safeUser(member) });
    } catch (error) {
      sendJson(response, error.statusCode || 400, { error: error.message || 'Could not accept invitation.' });
    }
    return;
  }
  if (url.pathname === '/api/auth/invitations' && request.method === 'POST') {
    try {
      const actor = getAuthenticatedUser(request);
      if (!actor) {
        sendJson(response, 401, { error: 'Sign in to invite a team member.' });
        return;
      }
      const body = await readRequestBody(request);
      const input = body?.member;
      const isCrmWideInvitation = body?.scope === 'crm';
      if (body?.scope !== undefined && !['crm', 'project'].includes(body.scope)) {
        sendJson(response, 400, { error: 'Choose a valid invitation scope.' });
        return;
      }
      if (!input || typeof input.name !== 'string' || !input.name.trim() ||
        !validEmail(input.email) || typeof input.phone !== 'string' || !input.phone.trim() ||
        !Array.isArray(input.memberships) || input.memberships.length === 0) {
        sendJson(response, 400, { error: 'A name, valid email, phone number, and project role are required.' });
        return;
      }
      const email = input.email.trim().toLowerCase();
      if (database.prepare('SELECT 1 FROM auth_users WHERE email = ?').get(email) ||
        readState().team.some((member) => member.email.toLowerCase() === email)) {
        sendJson(response, 409, { error: 'A team member already uses that email.' });
        return;
      }
      const memberships = input.memberships.map((membership) => {
        if (!membership || typeof membership.projectId !== 'string' ||
          !['Admin', 'Team Leader', 'Sales Executive'].includes(membership.role) ||
          !hasProjectRole(
            actor.id,
            membership.projectId,
            readState(),
            isCrmWideInvitation ? ['Admin'] : ['Admin', 'Team Leader']
          )) {
          throw Object.assign(new Error(
            isCrmWideInvitation
              ? 'Only an admin can add team members to projects from CRM Team.'
              : 'You cannot invite members to a project you do not manage.'
          ), { statusCode: 403 });
        }
        return { projectId: membership.projectId, role: membership.role };
      });
      if (new Set(memberships.map((membership) => membership.projectId)).size !== memberships.length) {
        sendJson(response, 400, { error: 'Each project can appear only once in the invitation.' });
        return;
      }
      const member = {
        id: `tm-${randomBytes(16).toString('hex')}`,
        name: input.name.trim(),
        email,
        phone: input.phone.trim(),
        availability: ['Active', 'Absent', 'On Leave'].includes(input.availability) ? input.availability : 'Active',
        memberships,
        avatarInitials: input.name.trim().split(/\s+/).map((part) => part[0]).join('').toUpperCase().slice(0, 2) || 'TM',
        targetMonthly: Number.isFinite(input.targetMonthly) && input.targetMonthly >= 0 ? input.targetMonthly : 0,
        joinedDate: new Date().toISOString().slice(0, 10),
      };
      const token = randomBytes(32).toString('hex');
      const inviteUrl = getInviteUrl(request, token);
      const state = readState();
      const inviteExpiry = Date.now() + INVITE_TTL_MS;
      const result = writeState({ ...state, team: [...state.team, member] }, state, actor, () => {
        database.prepare(`
          INSERT INTO auth_users (user_id, email, status, invite_token_hash, invite_expires_at)
          VALUES (?, ?, 'pending', ?, ?)
        `).run(member.id, email, hashToken(token), inviteExpiry);
      });
      if (result.changed) broadcastState(request.headers['x-client-id']);
      const delivery = await sendInvitationEmail(email, inviteUrl);
      sendJson(response, 201, {
        member,
        inviteUrl,
        inviteExpiresAt: inviteExpiry,
        ...delivery,
      });
    } catch (error) {
      sendJson(response, error.statusCode || 400, { error: error.message || 'Could not create invitation.' });
    }
    return;
  }
  const passwordResetMatch = url.pathname.match(/^\/api\/admin\/team-members\/([^/]+)\/password$/);
  if (passwordResetMatch && request.method === 'PUT') {
    try {
      const actor = getAuthenticatedUser(request);
      if (!actor) {
        sendJson(response, 401, { error: 'Sign in to reset a team member password.' });
        return;
      }
      const projectId = url.searchParams.get('projectId') || '';
      const targetUserId = decodeURIComponent(passwordResetMatch[1]);
      const state = readState();
      const target = state.team.find((member) => member.id === targetUserId);
      if (!target || !target.memberships.some((membership) => membership.projectId === projectId)) {
        sendJson(response, 404, { error: 'That team member is not assigned to this project.' });
        return;
      }
      if (!hasProjectRole(actor.id, projectId, state, ['Admin'])) {
        sendJson(response, 403, { error: 'Only this project’s admin can reset team member passwords.' });
        return;
      }
      const account = database.prepare('SELECT user_id FROM auth_users WHERE user_id = ?').get(targetUserId);
      if (!account) {
        sendJson(response, 404, { error: 'The team member login account was not found.' });
        return;
      }
      const body = await readRequestBody(request);
      const password = createPasswordRecord(body?.password);
      database.exec('BEGIN IMMEDIATE');
      try {
        database.prepare(`
          UPDATE auth_users SET password_salt = ?, password_hash = ?, status = 'active',
            invite_token_hash = NULL, invite_expires_at = NULL
          WHERE user_id = ?
        `).run(password.salt, password.digest, targetUserId);
        database.prepare('DELETE FROM auth_sessions WHERE user_id = ?').run(targetUserId);
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
      sendJson(response, 200, { updated: true });
    } catch (error) {
      sendJson(response, error.statusCode || 400, { error: error.message || 'Could not reset the team member password.' });
    }
    return;
  }
  const teamMemberAvailabilityMatch = url.pathname.match(/^\/api\/admin\/team-members\/([^/]+)\/availability$/);
  if (teamMemberAvailabilityMatch && request.method === 'PUT') {
    try {
      const actor = getAuthenticatedUser(request);
      if (!actor) {
        sendJson(response, 401, { error: 'Sign in to update a team member status.' });
        return;
      }

      const targetUserId = decodeURIComponent(teamMemberAvailabilityMatch[1]);
      if (targetUserId === actor.id) {
        sendJson(response, 400, { error: 'You cannot change your own account status here.' });
        return;
      }
      const body = await readRequestBody(request);
      if (!body || !['Active', 'Inactive'].includes(body.status)) {
        sendJson(response, 400, { error: 'Choose Active or Inactive.' });
        return;
      }

      const state = readState();
      const target = state.team.find((member) => member.id === targetUserId);
      if (!target || target.memberships.length === 0) {
        sendJson(response, 404, { error: 'That team member is not assigned to a project.' });
        return;
      }
      const projectIds = new Set(target.memberships.map((membership) => membership.projectId));
      if ([...projectIds].some((projectId) => !hasProjectRole(actor.id, projectId, state, ['Admin']))) {
        sendJson(response, 403, { error: 'You must be an admin of every project this member belongs to.' });
        return;
      }

      const deactivating = body.status === 'Inactive' && target.availability !== 'Deactivated';
      const reactivating = body.status === 'Active' && target.availability === 'Deactivated';
      const restoredLeads = reactivating
        ? state.leads.filter((lead) =>
            projectIds.has(lead.projectId) &&
            lead.assignedToId === null &&
            lead.inactiveAssignmentOwnerId === targetUserId
          ).length
        : 0;
      const assignmentRestoredAt = new Date().toISOString();
      const nextState = {
        ...state,
        team: state.team.map((member) =>
          member.id === targetUserId
            ? { ...member, availability: body.status === 'Inactive' ? 'Deactivated' : 'Active' }
            : member
        ),
        leads: deactivating
          ? state.leads.map((lead) =>
              projectIds.has(lead.projectId) && lead.assignedToId === targetUserId
                ? {
                    ...lead,
                    previousAssignedToId: targetUserId,
                    inactiveAssignmentOwnerId: targetUserId,
                    assignedToId: null,
                    assignedAt: undefined,
                    isEscalated: false,
                    isOverdue: false,
                  }
                : lead
            )
          : reactivating
            ? state.leads.map((lead) =>
                projectIds.has(lead.projectId) &&
                lead.assignedToId === null &&
                lead.inactiveAssignmentOwnerId === targetUserId
                  ? {
                      ...lead,
                      previousAssignedToId: undefined,
                      inactiveAssignmentOwnerId: undefined,
                      assignedToId: targetUserId,
                      assignedAt: assignmentRestoredAt,
                    }
                  : lead
              )
            : state.leads,
        followUps: deactivating
          ? state.followUps.map((followUp) =>
              projectIds.has(followUp.projectId) &&
              followUp.assignedToId === targetUserId &&
              followUp.status === 'Pending'
                ? { ...followUp, assignedToId: actor.id }
                : followUp
            )
          : state.followUps,
      };

      const result = writeState(nextState, state, actor, deactivating
        ? () => database.prepare('DELETE FROM auth_sessions WHERE user_id = ?').run(targetUserId)
        : null
      );
      if (result.changed) broadcastState(request.headers['x-client-id']);
      sendJson(response, 200, {
        data: stateForUser(result.data, actor.id),
        revision: result.revision,
        status: body.status,
        restoredLeads,
      });
    } catch (error) {
      sendJson(response, error.statusCode || 400, { error: error.message || 'Could not update the team member status.' });
    }
    return;
  }
  const teamMemberDeleteMatch = url.pathname.match(/^\/api\/admin\/team-members\/([^/]+)$/);
  if (teamMemberDeleteMatch && request.method === 'DELETE') {
    try {
      const actor = getAuthenticatedUser(request);
      if (!actor) {
        sendJson(response, 401, { error: 'Sign in to remove a team member.' });
        return;
      }
      const targetUserId = decodeURIComponent(teamMemberDeleteMatch[1]);
      if (targetUserId === actor.id) {
        sendJson(response, 400, { error: 'You cannot remove your own account.' });
        return;
      }

      const state = readState();
      const target = state.team.find((member) => member.id === targetUserId);
      if (!target) {
        sendJson(response, 404, { error: 'That team member was not found.' });
        return;
      }
      if (target.memberships.length === 0) {
        sendJson(response, 409, { error: 'That account has already been removed from all projects.' });
        return;
      }

      const projectIds = new Set(target.memberships.map((membership) => membership.projectId));
      if ([...projectIds].some((projectId) => !hasProjectRole(actor.id, projectId, state, ['Admin']))) {
        sendJson(response, 403, { error: 'You must be an admin of every project this member belongs to.' });
        return;
      }

      const leadsUnassigned = state.leads.filter(
        (lead) => projectIds.has(lead.projectId) && lead.assignedToId === targetUserId
      ).length;
      const followUpsReassigned = state.followUps.filter(
        (followUp) =>
          projectIds.has(followUp.projectId) &&
          followUp.assignedToId === targetUserId &&
          followUp.status === 'Pending'
      ).length;
      const nextState = {
        ...state,
        team: state.team.map((member) =>
          member.id === targetUserId
            ? { ...member, memberships: [], availability: 'Deactivated' }
            : member
        ),
        leads: state.leads.map((lead) =>
          projectIds.has(lead.projectId) && lead.assignedToId === targetUserId
            ? {
                ...lead,
                previousAssignedToId: targetUserId,
                inactiveAssignmentOwnerId: undefined,
                assignedToId: null,
                assignedAt: undefined,
                isEscalated: false,
                isOverdue: false,
              }
            : lead
        ),
        followUps: state.followUps.map((followUp) =>
          projectIds.has(followUp.projectId) &&
          followUp.assignedToId === targetUserId &&
          followUp.status === 'Pending'
            ? { ...followUp, assignedToId: actor.id }
            : followUp
        ),
      };

      const result = writeState(nextState, state, actor, () => {
        database.prepare(`
          UPDATE auth_users SET status = 'disabled', invite_token_hash = NULL, invite_expires_at = NULL
          WHERE user_id = ?
        `).run(targetUserId);
        database.prepare('DELETE FROM auth_sessions WHERE user_id = ?').run(targetUserId);
      });
      if (result.changed) broadcastState(request.headers['x-client-id']);
      sendJson(response, 200, {
        data: stateForUser(result.data, actor.id),
        revision: result.revision,
        removed: true,
        leadsUnassigned,
        followUpsReassigned,
      });
    } catch (error) {
      sendJson(response, error.statusCode || 400, { error: error.message || 'Could not remove the team member.' });
    }
    return;
  }
  if (url.pathname === '/api/admin/meta-integration' &&
    (request.method === 'GET' || request.method === 'PUT')) {
    try {
      const actor = getAuthenticatedUser(request);
      if (!actor) {
        sendJson(response, 401, { error: 'Sign in to manage Meta integration settings.' });
        return;
      }
      const state = readState();
      if (!canManageMetaIntegration(actor, state)) {
        sendJson(response, 403, { error: 'Only a project admin can manage Meta integration settings.' });
        return;
      }

      const existing = await readMetaIntegration();
      if (request.method === 'GET') {
        sendJson(response, 200, {
          appId: existing.appId,
          pageId: existing.pageId,
          formMappings: existing.formMappings,
          secrets: {
            appSecretConfigured: Boolean(existing.appSecret),
            pageAccessTokenConfigured: Boolean(existing.pageAccessToken),
            webhookVerifyTokenConfigured: Boolean(existing.webhookVerifyToken),
          },
        });
        return;
      }

      const body = await readRequestBody(request);
      const appId = typeof body?.appId === 'string' ? body.appId.trim() : '';
      const pageId = typeof body?.pageId === 'string' ? body.pageId.trim() : '';
      const appSecret = typeof body?.appSecret === 'string' && body.appSecret.trim()
        ? body.appSecret.trim()
        : existing.appSecret;
      const pageAccessToken = typeof body?.pageAccessToken === 'string' && body.pageAccessToken.trim()
        ? body.pageAccessToken.trim()
        : existing.pageAccessToken;
      const webhookVerifyToken = typeof body?.webhookVerifyToken === 'string' && body.webhookVerifyToken.trim()
        ? body.webhookVerifyToken.trim()
        : existing.webhookVerifyToken;
      if (!appId || !pageId || !appSecret || !pageAccessToken || !webhookVerifyToken) {
        sendJson(response, 400, { error: 'Enter the Meta App ID, Page ID, App Secret, Page Access Token, and webhook verify token.' });
        return;
      }
      if (!Array.isArray(body.formMappings) || body.formMappings.length > 100) {
        sendJson(response, 400, { error: 'Provide up to 100 Meta form-to-project mappings.' });
        return;
      }

      const formMappings = body.formMappings.map((mapping) => {
        const formId = typeof mapping?.formId === 'string' ? mapping.formId.trim() : '';
        const projectId = typeof mapping?.projectId === 'string' ? mapping.projectId.trim() : '';
        if (!formId || !projectId) {
          throw Object.assign(new Error('Every form mapping needs a Meta Form ID and CRM project.'), { statusCode: 400 });
        }
        if (!state.projects.some((project) => project.id === projectId) ||
          !hasProjectRole(actor.id, projectId, state, ['Admin'])) {
          throw Object.assign(new Error('You must be an admin of every project selected for form mapping.'), { statusCode: 403 });
        }
        return { formId, projectId };
      });
      if (new Set(formMappings.map((mapping) => mapping.formId)).size !== formMappings.length) {
        sendJson(response, 400, { error: 'Each Meta Form ID can be mapped only once.' });
        return;
      }

      const config = {
        appId,
        appSecret,
        pageId,
        pageAccessToken,
        webhookVerifyToken,
        formMappings,
      };
      await writeMetaIntegration(config);
      sendJson(response, 200, {
        appId: config.appId,
        pageId: config.pageId,
        formMappings: config.formMappings,
        secrets: {
          appSecretConfigured: true,
          pageAccessTokenConfigured: true,
          webhookVerifyTokenConfigured: true,
        },
      });
    } catch (error) {
      sendJson(response, error.statusCode || 400, { error: error.message || 'Could not save Meta integration settings.' });
    }
    return;
  }
  if (url.pathname === '/api/state' && request.method === 'GET') {
    const user = getAuthenticatedUser(request);
    if (!user) {
      sendJson(response, 401, { error: 'Sign in to access the CRM.' });
      return;
    }
    sendJson(response, 200, {
      data: stateForUser(readState(), user.id),
      initialized: isInitialized(),
      revision: getRevision(),
    });
    return;
  }
  if (url.pathname === '/api/events' && request.method === 'GET') {
    const user = getAuthenticatedUser(request);
    if (!user) {
      sendJson(response, 401, { error: 'Sign in to receive live updates.' });
      return;
    }
    const client = {
      id: url.searchParams.get('clientId'),
      userId: user.id,
      response,
    };
    response.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    });
    response.write(`data: ${JSON.stringify({ data: stateForUser(readState(), user.id), revision: getRevision() })}\n\n`);
    liveClients.add(client);
    const keepAlive = setInterval(() => response.write(': keep-alive\n\n'), 25000);
    response.on('close', () => {
      clearInterval(keepAlive);
      liveClients.delete(client);
    });
    return;
  }
  if (url.pathname === '/api/state' && request.method === 'PUT') {
    try {
      const user = getAuthenticatedUser(request);
      if (!user) {
        sendJson(response, 401, { error: 'Sign in to save CRM changes.' });
        return;
      }
      const body = await readRequestBody(request);
      const result = body && Object.hasOwn(body, 'data')
        ? writeState(body.data, body.baseState, user)
        : writeState(body, undefined, user);
      if (result.changed) broadcastState(request.headers['x-client-id']);
      sendJson(response, 200, { data: stateForUser(result.data, user.id), revision: result.revision });
    } catch (error) {
      sendJson(response, error.statusCode || 400, { error: error.message || 'Invalid state.' });
    }
    return;
  }
  if (url.pathname.startsWith('/api/')) {
    sendJson(response, 404, { error: 'API route not found.' });
    return;
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendJson(response, 405, { error: 'Method not allowed.' });
    return;
  }
  await serveStatic(url.pathname, response);
});

server.listen(port, host, () => {
  console.log(`Maztro CRM API and SQLite database listening at http://${host}:${port}`);
  console.log(`SQLite database: ${databaseFile}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => {
      database.close();
      process.exit(0);
    });
  });
}
