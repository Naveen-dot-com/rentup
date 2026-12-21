// ============================================================
// Minimal Hook Points for Existing `rentup-api` Worker
// Wire these calls into your existing fetch() router without altering
// any existing endpoints, auth logic, or response shapes.
// ============================================================

import {
  generateShareToken,
  enrichRoomsWithShareToken,
  handleManageRoomShare,
  handleGetTenantPortal,
  handleTenantChat,
} from './tenant_routes.js';

// ── 1) BEFORE landlord JWT auth check in fetch(request, env, ctx) ──
// Ensure CORS preflight allows GET, POST, OPTIONS on /api/tenant/*
const tenantGetMatch = url.pathname.match(/^\/api\/tenant\/([^/]+)$/);
if (tenantGetMatch && request.method === 'GET') {
  const token = decodeURIComponent(tenantGetMatch[1]);
  return handleGetTenantPortal(env, token, corsHeaders);
}

const tenantChatMatch = url.pathname.match(/^\/api\/tenant\/([^/]+)\/chat$/);
if (tenantChatMatch && request.method === 'POST') {
  const token = decodeURIComponent(tenantChatMatch[1]);
  return handleTenantChat(request, env, token, corsHeaders);
}

// ── 2) INSIDE landlord-authenticated POST /api/rooms/create handler ──
// When inserting a new room, generate a random share_token and set share_enabled = 1:
const shareToken = generateShareToken();
// INSERT INTO rooms (property_id, name, tenant_name, default_rent, user_id, share_token, share_enabled)
// VALUES (?, ?, ?, ?, ?, ?, 1)

// ── 3) INSIDE landlord-authenticated GET /api/rooms handler ──
// Keep every existing field untouched; append share_token & share_enabled:
const enrichedRows = await enrichRoomsWithShareToken(env, rows);
return jsonResponse({ data: enrichedRows }, 200, corsHeaders);

// ── 4) ADD landlord-authenticated POST /api/rooms/:id/share route ──
const roomShareMatch = url.pathname.match(/^\/api\/rooms\/(\d+)\/share$/);
if (roomShareMatch && request.method === 'POST') {
  // After existing JWT auth resolves `user.id`:
  return handleManageRoomShare(request, env, roomShareMatch[1], user.id, corsHeaders);
}
