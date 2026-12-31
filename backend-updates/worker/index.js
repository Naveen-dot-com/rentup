import {
  generateShareToken,
  enrichRoomsWithShareToken,
  handleManageRoomShare,
  handleGetTenantPortal,
  handleTenantChat,
  handleAdminAssistantChat,
  handleAdminTranscribe,
  handleTenantTranscribe,
} from './tenant_routes.js';

const ALLOWED_ORIGIN_RE = /^(https:\/\/naveen-dot-com\.github\.io|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
const SAFE_AVATAR_RE = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+\/=]+$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const VALID_THEMES = new Set(['light', 'dark']);
const VALID_LANGS = new Set(['en', 'hi']);
const VALID_CURRENCIES = new Set(['INR', 'PKR', 'USD', 'EUR', 'GBP']);
const COMMON_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password1',
  'qwerty123',
  '11111111',
  '00000000',
  'abcdefgh',
  'admin123',
]);

function getCorsHeaders(request) {
  const origin = request ? request.headers.get('Origin') : '';
  const headers = {
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Vary': 'Origin',
  };
  if (origin && ALLOWED_ORIGIN_RE.test(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

function json(data, status = 200, request = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...SECURITY_HEADERS,
      ...getCorsHeaders(request),
    },
  });
}

function err(message, status = 400, request = null) {
  return json({ success: false, error: message }, status, request);
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hashPassword(password) {
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const km = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, km, 256);
  const h = Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('');
  const s = Array.from(salt).map(b => b.toString(16).padStart(2, '0')).join('');
  return s + ':' + h;
}

async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [sHex, hHex] = parts;
  if (!/^[0-9a-f]+$/i.test(sHex) || !/^[0-9a-f]{64}$/i.test(hHex) || sHex.length % 2 !== 0) return false;
  const salt = new Uint8Array(sHex.match(/.{2}/g).map(b => parseInt(b, 16)));
  const enc = new TextEncoder();
  const km = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, km, 256);
  const computed = Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('');
  return timingSafeEqualStr(computed, hHex.toLowerCase());
}

function validateNewPassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return 'Password must be 8 to 128 characters';
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    return 'Please choose a stronger password';
  }
  return '';
}

async function createJWT(payload, secret) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const data = { ...payload, iat: now, exp: now + 86400 * 7 };
  const enc = new TextEncoder();
  const h = btoa(JSON.stringify(header)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  const p = btoa(JSON.stringify(data)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(h + '.' + p));
  const s = btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  return h + '.' + p + '.' + s;
}

async function verifyJWT(token, secret) {
  try {
    if (typeof token !== 'string' || token.length > 2048) return null;
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
    const [h, p, s] = parts;
    const header = JSON.parse(atob(h.replace(/-/g, '+').replace(/_/g, '/')));
    if (!header || header.alg !== 'HS256') return null;
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const sigBuf = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const valid = await crypto.subtle.verify('HMAC', key, sigBuf, enc.encode(h + '.' + p));
    if (!valid) return null;
    const payload = JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/')));
    const now = Math.floor(Date.now() / 1000);
    if (!payload || !Number.isInteger(payload.userId) || payload.userId <= 0) return null;
    if (!payload.exp || typeof payload.exp !== 'number' || payload.exp < now) return null;
    return payload;
  } catch {
    return null;
  }
}

async function authenticate(request, env) {
  const auth = request.headers.get('Authorization');
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const payload = await verifyJWT(auth.slice(7).trim(), env.JWT_SECRET);
  if (!payload) return null;
  const userRow = await env.DB.prepare(
    'SELECT id, email, COALESCE(token_version, 1) as token_version FROM users WHERE id = ?'
  ).bind(payload.userId).first();
  if (!userRow) return null;
  const tokenTv = payload.tv !== undefined ? Number(payload.tv) : 1;
  if (Number(userRow.token_version) !== tokenTv) return null;
  return { userId: userRow.id, email: userRow.email, tokenVersion: Number(userRow.token_version) };
}

function getClientIp(request) {
  return request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown';
}

async function checkRateLimit(env, key, limit = 15, windowSec = 900, { failClosed = true } = {}) {
  const now = Math.floor(Date.now() / 1000);
  try {
    if (crypto.getRandomValues(new Uint8Array(1))[0] < 8) {
      await env.DB.prepare('DELETE FROM auth_attempts WHERE reset_at <= ?').bind(now).run();
    }
    const row = await env.DB.prepare(
      'INSERT INTO auth_attempts (key, count, reset_at) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = CASE WHEN auth_attempts.reset_at <= ? THEN 1 ELSE auth_attempts.count + 1 END, reset_at = CASE WHEN auth_attempts.reset_at <= ? THEN ? ELSE auth_attempts.reset_at END RETURNING count'
    )
      .bind(key, now + windowSec, now, now, now + windowSec)
      .first();
    if (!row) return !failClosed;
    return Number(row.count) <= limit;
  } catch {
    return !failClosed;
  }
}

async function resetRateLimit(env, key) {
  try {
    await env.DB.prepare('DELETE FROM auth_attempts WHERE key = ?').bind(key).run();
  } catch {}
}

function parsePositiveId(raw) {
  if (!/^\d+$/.test(String(raw || ''))) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function cleanStr(val, maxLen) {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
}

function parseNonNegFloat(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0 || n > 1e9) return null;
  return n;
}

function matchRoute(method, path, pattern) {
  if (method !== pattern.method) return null;
  const pp = pattern.path.split('/');
  const cp = path.split('/');
  if (pp.length !== cp.length) return null;
  const params = {};
  for (let i = 0; i < pp.length; i++) {
    if (pp[i].startsWith(':')) params[pp[i].slice(1)] = cp[i];
    else if (pp[i] !== cp[i]) return null;
  }
  return params;
}

async function handleRegister(req, env) {
  if (String(env.ALLOW_REGISTRATION || '').toLowerCase() === 'false') {
    return err('New account registration is currently disabled', 403, req);
  }
  const ip = getClientIp(req);
  if (!(await checkRateLimit(env, `reg:${ip}`, 10, 900))) {
    return err('Too many registration attempts, please try again later', 429, req);
  }
  const body = await req.json().catch(() => null);
  if (!body || !body.email || !body.password || !body.name) {
    return err('Name, email and password are required', 400, req);
  }
  const email = cleanStr(body.email, 254).toLowerCase();
  const name = cleanStr(body.name, 120);
  if (!EMAIL_RE.test(email)) return err('Valid email address is required', 400, req);
  if (!name) return err('Name is required', 400, req);
  const pwdErr = validateNewPassword(body.password);
  if (pwdErr) return err(pwdErr, 400, req);

  const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (existing) {
    // Neutral message avoids revealing registered emails
    return err('Unable to create account with these details. If you already have an account, please sign in.', 400, req);
  }
  const hash = await hashPassword(body.password);
  const result = await env.DB.prepare(
    'INSERT INTO users (email, password_hash, name, token_version) VALUES (?, ?, ?, 1)'
  ).bind(email, hash, name).run();
  const userId = result.meta.last_row_id;
  await env.DB.prepare(
    "INSERT INTO settings (user_id, theme, language, currency) VALUES (?, 'light', 'en', 'INR')"
  ).bind(userId).run();
  const token = await createJWT({ userId, email, tv: 1 }, env.JWT_SECRET);
  return json({ success: true, token, user: { id: userId, email, name, avatar: '' } }, 201, req);
}

async function handleLogin(req, env) {
  const body = await req.json().catch(() => null);
  if (!body || !body.email || !body.password) {
    return err('Email and password are required', 400, req);
  }
  const email = cleanStr(body.email, 254).toLowerCase();
  const ip = getClientIp(req);
  const rlKey = `login:${ip}:${email}`;
  if (!(await checkRateLimit(env, rlKey, 15, 900))) {
    return err('Too many login attempts, please try again later', 429, req);
  }
  // Keep login compatible with all existing user password lengths
  if (!EMAIL_RE.test(email) || typeof body.password !== 'string' || body.password.length > 128) {
    return err('Invalid credentials', 401, req);
  }
  const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
  if (!user) return err('Invalid credentials', 401, req);
  const valid = await verifyPassword(body.password, user.password_hash);
  if (!valid) return err('Invalid credentials', 401, req);
  await resetRateLimit(env, rlKey);
  const tv = Number(user.token_version || 1);
  const token = await createJWT({ userId: user.id, email: user.email, tv }, env.JWT_SECRET);
  return json({ success: true, token, user: { id: user.id, email: user.email, name: user.name, avatar: user.avatar || '' } }, 200, req);
}

async function getProfile(req, user, env) {
  const row = await env.DB.prepare("SELECT id, email, name, COALESCE(avatar, '') as avatar FROM users WHERE id = ?")
    .bind(user.userId).first();
  if (!row) return err('User not found', 404, req);
  return json({ success: true, data: row }, 200, req);
}

async function updateProfile(req, user, env) {
  const body = await req.json().catch(() => null);
  if (!body) return err('Request body required', 400, req);
  const existing = await env.DB.prepare("SELECT id, email, name, COALESCE(avatar, '') as avatar FROM users WHERE id = ?")
    .bind(user.userId).first();
  if (!existing) return err('User not found', 404, req);
  let avatar = existing.avatar || '';
  if (body.avatar !== undefined) {
    if (body.avatar === null || body.avatar === '') {
      avatar = '';
    } else if (typeof body.avatar === 'string') {
      if (body.avatar.length > 262144) return err('Avatar image is too large (max 256 KB)', 400, req);
      if (!SAFE_AVATAR_RE.test(body.avatar)) return err('Invalid avatar image format', 400, req);
      avatar = body.avatar;
    } else {
      return err('Invalid avatar value', 400, req);
    }
  }
  const cleanName = body.name !== undefined ? cleanStr(body.name, 120) : existing.name;
  const name = cleanName || existing.name;
  await env.DB.prepare('UPDATE users SET name = ?, avatar = ? WHERE id = ?').bind(name, avatar, user.userId).run();
  return json({ success: true, data: { id: existing.id, email: existing.email, name, avatar } }, 200, req);
}

async function changePassword(req, user, env) {
  const rlKey = `pwd:${user.userId}`;
  if (!(await checkRateLimit(env, rlKey, 10, 900))) {
    return err('Too many password attempts, please try again later', 429, req);
  }
  const body = await req.json().catch(() => null);
  if (!body || !body.current_password || !body.new_password) {
    return err('Current password and new password are required', 400, req);
  }
  if (typeof body.current_password !== 'string' || body.current_password.length > 128) {
    return err('Current password is incorrect', 400, req);
  }
  const pwdErr = validateNewPassword(body.new_password);
  if (pwdErr) return err(pwdErr, 400, req);

  const row = await env.DB.prepare('SELECT id, email, password_hash, COALESCE(token_version, 1) as token_version FROM users WHERE id = ?')
    .bind(user.userId).first();
  if (!row) return err('User not found', 404, req);
  const valid = await verifyPassword(body.current_password, row.password_hash);
  if (!valid) return err('Current password is incorrect', 400, req);
  const newHash = await hashPassword(body.new_password);
  const nextTv = Number(row.token_version || 1) + 1;
  await env.DB.prepare('UPDATE users SET password_hash = ?, token_version = ? WHERE id = ?')
    .bind(newHash, nextTv, user.userId).run();
  await resetRateLimit(env, rlKey);
  const newToken = await createJWT({ userId: row.id, email: row.email, tv: nextTv }, env.JWT_SECRET);
  return json({ success: true, token: newToken }, 200, req);
}

async function getProperties(req, user, env) {
  const { results } = await env.DB.prepare(
    'SELECT p.*, (SELECT COUNT(*) FROM rooms WHERE property_id = p.id) as room_count FROM properties p WHERE p.user_id = ? ORDER BY p.created_at DESC'
  ).bind(user.userId).all();
  return json({ success: true, data: results }, 200, req);
}

async function createProperty(req, user, env) {
  const body = await req.json().catch(() => null);
  const name = cleanStr(body && body.name, 120);
  if (!name) return err('Property name is required', 400, req);
  const address = cleanStr(body && body.address, 300);
  const rate = parseNonNegFloat(body && body.electricity_rate, 35);
  if (rate === null || rate <= 0 || rate > 10000) return err('Invalid electricity rate', 400, req);
  const result = await env.DB.prepare('INSERT INTO properties (user_id, name, address, electricity_rate) VALUES (?, ?, ?, ?)')
    .bind(user.userId, name, address, rate).run();
  return json({ success: true, data: { id: result.meta.last_row_id, name, address, electricity_rate: rate } }, 201, req);
}

async function updateProperty(req, user, env, rawId) {
  const id = parsePositiveId(rawId);
  if (!id) return err('Invalid property id', 400, req);
  const body = await req.json().catch(() => null);
  const name = cleanStr(body && body.name, 120);
  if (!name) return err('Property name is required', 400, req);
  const existing = await env.DB.prepare('SELECT id FROM properties WHERE id = ? AND user_id = ?').bind(id, user.userId).first();
  if (!existing) return err('Property not found', 404, req);
  const address = cleanStr(body && body.address, 300);
  const rate = parseNonNegFloat(body && body.electricity_rate, 35);
  if (rate === null || rate <= 0 || rate > 10000) return err('Invalid electricity rate', 400, req);
  await env.DB.prepare('UPDATE properties SET name = ?, address = ?, electricity_rate = ? WHERE id = ? AND user_id = ?')
    .bind(name, address, rate, id, user.userId).run();
  return json({ success: true }, 200, req);
}

async function deleteProperty(req, user, env, rawId) {
  const id = parsePositiveId(rawId);
  if (!id) return err('Invalid property id', 400, req);
  const existing = await env.DB.prepare('SELECT id FROM properties WHERE id = ? AND user_id = ?').bind(id, user.userId).first();
  if (!existing) return err('Property not found', 404, req);
  await env.DB.prepare('DELETE FROM properties WHERE id = ? AND user_id = ?').bind(id, user.userId).run();
  return json({ success: true }, 200, req);
}

async function getRooms(req, user, env) {
  const url = new URL(req.url);
  const propertyIdParam = url.searchParams.get('property_id');
  let query = 'SELECT r.*, p.name as property_name, p.electricity_rate as property_electricity_rate FROM rooms r JOIN properties p ON r.property_id = p.id WHERE r.user_id = ?';
  const params = [user.userId];
  if (propertyIdParam) {
    const pid = parsePositiveId(propertyIdParam);
    if (!pid) return err('Invalid property_id', 400, req);
    query += ' AND r.property_id = ?';
    params.push(pid);
  }
  query += ' ORDER BY p.name, r.name';
  const { results } = await env.DB.prepare(query).bind(...params).all();
  const enriched = await enrichRoomsWithShareToken(env, results);
  return json({ success: true, data: enriched }, 200, req);
}

async function createRoom(req, user, env) {
  const body = await req.json().catch(() => null);
  const name = cleanStr(body && body.name, 120);
  const propertyId = parsePositiveId(body && body.property_id);
  if (!name || !propertyId) return err('Room name and property_id are required', 400, req);
  const prop = await env.DB.prepare('SELECT id FROM properties WHERE id = ? AND user_id = ?').bind(propertyId, user.userId).first();
  if (!prop) return err('Property not found', 404, req);
  const rent = parseNonNegFloat(body && body.default_rent, 0);
  if (rent === null) return err('Invalid rent amount', 400, req);
  const tenant = cleanStr(body && body.tenant_name, 120);
  const shareToken = generateShareToken();
  const result = await env.DB.prepare('INSERT INTO rooms (property_id, user_id, name, default_rent, tenant_name, share_token, share_enabled) VALUES (?, ?, ?, ?, ?, ?, 1)')
    .bind(propertyId, user.userId, name, rent, tenant, shareToken).run();
  return json({ success: true, data: { id: result.meta.last_row_id, name, default_rent: rent, property_id: propertyId, tenant_name: tenant, share_token: shareToken, share_enabled: 1 } }, 201, req);
}

async function updateRoom(req, user, env, rawId) {
  const id = parsePositiveId(rawId);
  if (!id) return err('Invalid room id', 400, req);
  const body = await req.json().catch(() => null);
  const name = cleanStr(body && body.name, 120);
  if (!name) return err('Room name is required', 400, req);
  const existing = await env.DB.prepare('SELECT id, property_id FROM rooms WHERE id = ? AND user_id = ?').bind(id, user.userId).first();
  if (!existing) return err('Room not found', 404, req);
  let targetPropertyId = existing.property_id;
  if (body && body.property_id !== undefined && body.property_id !== null && body.property_id !== '') {
    const pid = parsePositiveId(body.property_id);
    if (!pid) return err('Invalid property_id', 400, req);
    const prop = await env.DB.prepare('SELECT id FROM properties WHERE id = ? AND user_id = ?').bind(pid, user.userId).first();
    if (!prop) return err('Property not found', 404, req);
    targetPropertyId = pid;
  }
  const rent = parseNonNegFloat(body && body.default_rent, 0);
  if (rent === null) return err('Invalid rent amount', 400, req);
  const tenant = cleanStr(body && body.tenant_name, 120);
  await env.DB.prepare('UPDATE rooms SET property_id = ?, name = ?, default_rent = ?, tenant_name = ? WHERE id = ? AND user_id = ?')
    .bind(targetPropertyId, name, rent, tenant, id, user.userId).run();
  return json({ success: true }, 200, req);
}

async function deleteRoom(req, user, env, rawId) {
  const id = parsePositiveId(rawId);
  if (!id) return err('Invalid room id', 400, req);
  const existing = await env.DB.prepare('SELECT id FROM rooms WHERE id = ? AND user_id = ?').bind(id, user.userId).first();
  if (!existing) return err('Room not found', 404, req);
  await env.DB.prepare('DELETE FROM rooms WHERE id = ? AND user_id = ?').bind(id, user.userId).run();
  return json({ success: true }, 200, req);
}

async function getBills(req, user, env) {
  const url = new URL(req.url);
  const month = url.searchParams.get('month');
  const propertyId = url.searchParams.get('property_id');
  let query = 'SELECT b.*, r.name as room_name, r.tenant_name, p.name as property_name FROM monthly_bills b JOIN rooms r ON b.room_id = r.id JOIN properties p ON r.property_id = p.id WHERE b.user_id = ?';
  const params = [user.userId];
  if (month) {
    if (!MONTH_RE.test(month)) return err('Month must be YYYY-MM format', 400, req);
    query += ' AND b.month = ?';
    params.push(month);
  }
  if (propertyId) {
    const pid = parsePositiveId(propertyId);
    if (!pid) return err('Invalid property_id', 400, req);
    query += ' AND r.property_id = ?';
    params.push(pid);
  }
  query += ' ORDER BY b.month DESC, p.name, r.name';
  const { results } = await env.DB.prepare(query).bind(...params).all();
  return json({ success: true, data: results }, 200, req);
}

async function createBill(req, user, env) {
  const body = await req.json().catch(() => null);
  const roomId = parsePositiveId(body && body.room_id);
  if (!body || !roomId || !body.month) return err('room_id and month are required', 400, req);
  if (typeof body.month !== 'string' || !MONTH_RE.test(body.month)) return err('Month must be YYYY-MM format', 400, req);
  const room = await env.DB.prepare(
    'SELECT r.*, p.electricity_rate FROM rooms r JOIN properties p ON r.property_id = p.id WHERE r.id = ? AND r.user_id = ?'
  ).bind(roomId, user.userId).first();
  if (!room) return err('Room not found', 404, req);
  const rate = room.electricity_rate || 35;
  const rentAmount = parseNonNegFloat(body.rent_amount, room.default_rent);
  const elecReadingPrev = parseNonNegFloat(body.elec_reading_prev, 0);
  const elecReadingCurrent = parseNonNegFloat(body.elec_reading, 0);
  const gasUnits = parseNonNegFloat(body.gas_units, 0);
  const gasAmount = parseNonNegFloat(body.gas_amount, 0);
  if (rentAmount === null || elecReadingPrev === null || elecReadingCurrent === null || gasUnits === null || gasAmount === null) {
    return err('Invalid numeric bill values', 400, req);
  }
  let elecUnits = body.electricity_units !== undefined && body.electricity_units !== null && body.electricity_units !== ''
    ? parseNonNegFloat(body.electricity_units, 0)
    : (elecReadingCurrent >= elecReadingPrev ? elecReadingCurrent - elecReadingPrev : 0);
  if (elecUnits === null) return err('Invalid electricity_units value', 400, req);
  const elecAmount = Math.round(elecUnits * rate * 100) / 100;
  const total = Math.round((rentAmount + elecAmount + gasAmount) * 100) / 100;
  const notes = cleanStr(body.notes, 2000);
  try {
    const result = await env.DB.prepare(
      'INSERT INTO monthly_bills (room_id, user_id, month, rent_amount, electricity_units, elec_reading, elec_reading_prev, electricity_rate, electricity_amount, gas_units, gas_amount, total_amount, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(roomId, user.userId, body.month, rentAmount, elecUnits, elecReadingCurrent, elecReadingPrev, rate, elecAmount, gasUnits, gasAmount, total, notes).run();
    return json({
      success: true,
      data: {
        id: result.meta.last_row_id,
        rent_amount: rentAmount,
        electricity_units: elecUnits,
        elec_reading: elecReadingCurrent,
        elec_reading_prev: elecReadingPrev,
        electricity_rate: rate,
        electricity_amount: elecAmount,
        gas_units: gasUnits,
        gas_amount: gasAmount,
        total_amount: total,
      },
    }, 201, req);
  } catch (e) {
    if (e.message && e.message.includes('UNIQUE')) {
      return err('Bill already exists for this room and month', 400, req);
    }
    throw e;
  }
}

async function updateBill(req, user, env, rawId) {
  const id = parsePositiveId(rawId);
  if (!id) return err('Invalid bill id', 400, req);
  const body = await req.json().catch(() => null);
  if (!body) return err('Request body required', 400, req);
  const bill = await env.DB.prepare('SELECT * FROM monthly_bills WHERE id = ? AND user_id = ?').bind(id, user.userId).first();
  if (!bill) return err('Bill not found', 404, req);
  const room = await env.DB.prepare(
    'SELECT r.*, p.electricity_rate FROM rooms r JOIN properties p ON r.property_id = p.id WHERE r.id = ? AND r.user_id = ?'
  ).bind(bill.room_id, user.userId).first();
  const rate = room ? room.electricity_rate : bill.electricity_rate;
  const rentAmount = body.rent_amount !== undefined ? parseNonNegFloat(body.rent_amount, bill.rent_amount) : bill.rent_amount;
  const elecReadingPrev = body.elec_reading_prev !== undefined ? parseNonNegFloat(body.elec_reading_prev, 0) : bill.elec_reading_prev;
  const elecReadingCurrent = body.elec_reading !== undefined ? parseNonNegFloat(body.elec_reading, 0) : bill.elec_reading;
  const gasUnits = body.gas_units !== undefined ? parseNonNegFloat(body.gas_units, 0) : bill.gas_units;
  const gasAmount = body.gas_amount !== undefined ? parseNonNegFloat(body.gas_amount, 0) : bill.gas_amount;
  if (rentAmount === null || elecReadingPrev === null || elecReadingCurrent === null || gasUnits === null || gasAmount === null) {
    return err('Invalid numeric bill values', 400, req);
  }
  let elecUnits = body.electricity_units !== undefined && body.electricity_units !== null && body.electricity_units !== ''
    ? parseNonNegFloat(body.electricity_units, 0)
    : (elecReadingCurrent >= elecReadingPrev ? elecReadingCurrent - elecReadingPrev : 0);
  if (elecUnits === null) return err('Invalid electricity_units value', 400, req);
  const elecAmount = Math.round(elecUnits * rate * 100) / 100;
  const total = Math.round((rentAmount + elecAmount + gasAmount) * 100) / 100;
  const notes = body.notes !== undefined ? cleanStr(body.notes, 2000) : bill.notes;
  await env.DB.prepare(
    "UPDATE monthly_bills SET rent_amount=?, electricity_units=?, elec_reading=?, elec_reading_prev=?, electricity_rate=?, electricity_amount=?, gas_units=?, gas_amount=?, total_amount=?, notes=?, updated_at=datetime('now') WHERE id=? AND user_id=?"
  ).bind(rentAmount, elecUnits, elecReadingCurrent, elecReadingPrev, rate, elecAmount, gasUnits, gasAmount, total, notes, id, user.userId).run();
  return json({
    success: true,
    data: {
      rent_amount: rentAmount,
      electricity_units: elecUnits,
      elec_reading: elecReadingCurrent,
      elec_reading_prev: elecReadingPrev,
      electricity_rate: rate,
      electricity_amount: elecAmount,
      gas_units: gasUnits,
      gas_amount: gasAmount,
      total_amount: total,
    },
  }, 200, req);
}

async function cyclePaidStatus(req, user, env, rawId) {
  const id = parsePositiveId(rawId);
  if (!id) return err('Invalid bill id', 400, req);
  const bill = await env.DB.prepare('SELECT id, is_paid FROM monthly_bills WHERE id = ? AND user_id = ?').bind(id, user.userId).first();
  if (!bill) return err('Bill not found', 404, req);
  const next = bill.is_paid === 0 ? 1 : bill.is_paid === 1 ? 2 : 0;
  await env.DB.prepare("UPDATE monthly_bills SET is_paid = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?")
    .bind(next, id, user.userId).run();
  return json({ success: true, data: { is_paid: next } }, 200, req);
}

async function deleteBill(req, user, env, rawId) {
  const id = parsePositiveId(rawId);
  if (!id) return err('Invalid bill id', 400, req);
  const existing = await env.DB.prepare('SELECT id FROM monthly_bills WHERE id = ? AND user_id = ?').bind(id, user.userId).first();
  if (!existing) return err('Bill not found', 404, req);
  await env.DB.prepare('DELETE FROM monthly_bills WHERE id = ? AND user_id = ?').bind(id, user.userId).run();
  return json({ success: true }, 200, req);
}

async function getDashboard(req, user, env) {
  const url = new URL(req.url);
  const now = new Date();
  const monthParam = url.searchParams.get('month');
  if (monthParam && !MONTH_RE.test(monthParam)) {
    return err('Month must be YYYY-MM format', 400, req);
  }
  const currentMonth = monthParam || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [props, rooms, monthBills, unpaidBills] = await Promise.all([
    env.DB.prepare('SELECT COUNT(*) as count FROM properties WHERE user_id = ?').bind(user.userId).first(),
    env.DB.prepare('SELECT COUNT(*) as count FROM rooms WHERE user_id = ?').bind(user.userId).first(),
    env.DB.prepare('SELECT COALESCE(SUM(total_amount),0) as revenue, COUNT(*) as count FROM monthly_bills WHERE user_id = ? AND month = ?').bind(user.userId, currentMonth).first(),
    env.DB.prepare('SELECT COUNT(*) as count FROM monthly_bills WHERE user_id = ? AND is_paid = 0').bind(user.userId).first(),
  ]);
  const { results: chartData } = await env.DB.prepare(
    'SELECT month, COALESCE(SUM(rent_amount),0) as rent, COALESCE(SUM(electricity_amount),0) as electricity, COALESCE(SUM(gas_amount),0) as gas, COALESCE(SUM(total_amount),0) as total, COUNT(*) as bills FROM monthly_bills WHERE user_id = ? GROUP BY month ORDER BY month DESC LIMIT 6'
  ).bind(user.userId).all();
  const { results: recentBills } = await env.DB.prepare(
    'SELECT b.*, r.name as room_name, r.tenant_name, p.name as property_name FROM monthly_bills b JOIN rooms r ON b.room_id = r.id JOIN properties p ON r.property_id = p.id WHERE b.user_id = ? ORDER BY b.created_at DESC LIMIT 5'
  ).bind(user.userId).all();
  return json({
    success: true,
    data: {
      total_properties: props.count,
      total_rooms: rooms.count,
      monthly_revenue: monthBills.revenue,
      monthly_bills_count: monthBills.count,
      unpaid_count: unpaidBills.count,
      current_month: currentMonth,
      recent_bills: recentBills,
      chart_data: chartData.reverse(),
    },
  }, 200, req);
}

async function getSettings(req, user, env) {
  let s = await env.DB.prepare('SELECT id, theme, language, currency FROM settings WHERE user_id = ?').bind(user.userId).first();
  if (!s) {
    await env.DB.prepare("INSERT INTO settings (user_id, theme, language, currency) VALUES (?, 'light', 'en', 'INR')").bind(user.userId).run();
    s = await env.DB.prepare('SELECT id, theme, language, currency FROM settings WHERE user_id = ?').bind(user.userId).first();
  }
  return json({ success: true, data: s }, 200, req);
}

async function updateSettings(req, user, env) {
  const body = await req.json().catch(() => null);
  if (!body) return err('Request body required', 400, req);
  let s = await env.DB.prepare('SELECT theme, currency, language FROM settings WHERE user_id = ?').bind(user.userId).first();
  if (!s) {
    await env.DB.prepare("INSERT INTO settings (user_id, theme, language, currency) VALUES (?, 'light', 'en', 'INR')").bind(user.userId).run();
    s = { theme: 'light', currency: 'INR', language: 'en' };
  }
  const theme = body.theme !== undefined ? String(body.theme) : s.theme;
  const currency = body.currency !== undefined ? String(body.currency) : s.currency;
  const language = body.language !== undefined ? String(body.language) : (s.language || 'en');
  if (!VALID_THEMES.has(theme)) return err('Invalid theme', 400, req);
  if (!VALID_CURRENCIES.has(currency)) return err('Invalid currency', 400, req);
  if (!VALID_LANGS.has(language)) return err('Invalid language', 400, req);
  await env.DB.prepare('UPDATE settings SET theme=?, currency=?, language=? WHERE user_id=?')
    .bind(theme, currency, language, user.userId).run();
  return json({ success: true, data: { theme, currency, language } }, 200, req);
}

async function exportData(req, user, env) {
  if (!(await checkRateLimit(env, `export:${user.userId}`, 10, 60, { failClosed: true }))) {
    return err('Too many export requests, please wait a moment', 429, req);
  }
  const [properties, rooms, bills, settings] = await Promise.all([
    env.DB.prepare('SELECT id, name, address, electricity_rate, created_at FROM properties WHERE user_id = ?').bind(user.userId).all(),
    env.DB.prepare('SELECT id, property_id, name, tenant_name, default_rent, created_at FROM rooms WHERE user_id = ?').bind(user.userId).all(),
    env.DB.prepare('SELECT id, room_id, month, rent_amount, electricity_units, elec_reading, elec_reading_prev, electricity_rate, electricity_amount, gas_units, gas_amount, total_amount, is_paid, notes, created_at, updated_at FROM monthly_bills WHERE user_id = ?').bind(user.userId).all(),
    env.DB.prepare('SELECT theme, language, currency FROM settings WHERE user_id = ?').bind(user.userId).first(),
  ]);
  return json({
    success: true,
    data: {
      exported_at: new Date().toISOString(),
      properties: properties.results,
      rooms: rooms.results,
      bills: bills.results,
      settings,
    },
  }, 200, req);
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...SECURITY_HEADERS, ...getCorsHeaders(request) } });
    }
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method;
    try {
      if (method === 'POST' && path === '/api/register') return handleRegister(request, env);
      if (method === 'POST' && path === '/api/login') return handleLogin(request, env);
      if (method === 'GET' && path === '/') return json({ message: 'RentUp API v3.2' }, 200, request);

      let tenantParams = matchRoute(method, path, { method: 'GET', path: '/api/tenant/:token' });
      if (tenantParams) {
        let token = '';
        try { token = decodeURIComponent(tenantParams.token); } catch { return err('Link invalid or disabled', 404, request); }
        return handleGetTenantPortal(env, token, getCorsHeaders(request), {
          clientIp: getClientIp(request),
          checkRateLimit: (key, limit, winSec, opts) => checkRateLimit(env, key, limit, winSec, opts),
        });
      }
      tenantParams = matchRoute(method, path, { method: 'POST', path: '/api/tenant/:token/chat' });
      if (tenantParams) {
        let token = '';
        try { token = decodeURIComponent(tenantParams.token); } catch { return err('Link invalid or disabled', 404, request); }
        return handleTenantChat(request, env, token, getCorsHeaders(request), {
          checkRateLimit: (key, limit, winSec, opts) => checkRateLimit(env, key, limit, winSec, opts),
        });
      }
      tenantParams = matchRoute(method, path, { method: 'POST', path: '/api/tenant/:token/transcribe' });
      if (tenantParams) {
        let token = '';
        try { token = decodeURIComponent(tenantParams.token); } catch { return err('Link invalid or disabled', 404, request); }
        return handleTenantTranscribe(request, env, token, getCorsHeaders(request), {
          clientIp: getClientIp(request),
          checkRateLimit: (key, limit, winSec, opts) => checkRateLimit(env, key, limit, winSec, opts),
        });
      }

      const user = await authenticate(request, env);
      if (!user) return err('Unauthorized', 401, request);

      if (method === 'POST' && path === '/api/assistant/chat') {
        return handleAdminAssistantChat(request, env, user, getCorsHeaders(request), {
          checkRateLimit: (key, limit, winSec, opts) => checkRateLimit(env, key, limit, winSec, opts),
        });
      }
      if (method === 'POST' && path === '/api/assistant/transcribe') {
        return handleAdminTranscribe(request, env, user, getCorsHeaders(request), {
          checkRateLimit: (key, limit, winSec, opts) => checkRateLimit(env, key, limit, winSec, opts),
        });
      }

      if (!(await checkRateLimit(env, `api:${user.userId}`, 180, 60, { failClosed: false }))) {
        return err('Too many requests, please wait a moment', 429, request);
      }

      if (method === 'GET' && path === '/api/profile') return getProfile(request, user, env);
      if (method === 'PUT' && path === '/api/profile') return updateProfile(request, user, env);
      if (method === 'PUT' && path === '/api/profile/password') return changePassword(request, user, env);
      if (method === 'GET' && path === '/api/properties') return getProperties(request, user, env);
      if (method === 'POST' && path === '/api/properties') return createProperty(request, user, env);

      let params = matchRoute(method, path, { method: 'PUT', path: '/api/properties/:id' });
      if (params) return updateProperty(request, user, env, params.id);
      params = matchRoute(method, path, { method: 'DELETE', path: '/api/properties/:id' });
      if (params) return deleteProperty(request, user, env, params.id);

      if (method === 'GET' && path === '/api/rooms') return getRooms(request, user, env);
      if (method === 'POST' && path === '/api/rooms') return createRoom(request, user, env);

      params = matchRoute(method, path, { method: 'PUT', path: '/api/rooms/:id' });
      if (params) return updateRoom(request, user, env, params.id);
      params = matchRoute(method, path, { method: 'DELETE', path: '/api/rooms/:id' });
      if (params) return deleteRoom(request, user, env, params.id);
      params = matchRoute(method, path, { method: 'POST', path: '/api/rooms/:id/share' });
      if (params) return handleManageRoomShare(request, env, params.id, user.userId, getCorsHeaders(request));

      if (method === 'GET' && path === '/api/bills') return getBills(request, user, env);
      if (method === 'POST' && path === '/api/bills') return createBill(request, user, env);

      params = matchRoute(method, path, { method: 'PUT', path: '/api/bills/:id' });
      if (params) return updateBill(request, user, env, params.id);
      params = matchRoute(method, path, { method: 'PUT', path: '/api/bills/:id/paid' });
      if (params) return cyclePaidStatus(request, user, env, params.id);
      params = matchRoute(method, path, { method: 'DELETE', path: '/api/bills/:id' });
      if (params) return deleteBill(request, user, env, params.id);

      if (method === 'GET' && path === '/api/dashboard') return getDashboard(request, user, env);
      if (method === 'GET' && path === '/api/settings') return getSettings(request, user, env);
      if (method === 'PUT' && path === '/api/settings') return updateSettings(request, user, env);
      if (method === 'GET' && path === '/api/export') return exportData(request, user, env);

      return err('Not found', 404, request);
    } catch (e) {
      console.error('Worker error:', e);
      return err('Internal server error', 500, request);
    }
  },
};
