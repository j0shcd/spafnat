import type { Env } from '../../env';
import { jwtVerify } from 'jose';
import { jsonResponse } from '../../lib/helpers';

// One admin account. Share a burst allowance across its sessions on this isolate.
// Only the refill timestamp survives requests. New isolates start with a full burst.
const WRITE_BURST = 600; // upload, remove and replace 180 photos, plus edits
const REFILL_MS = 1_000;
let fullyReplenishedAt = 0;

function reserveWrite(): number {
  const now = Date.now();
  const next = Math.max(now, fullyReplenishedAt) + REFILL_MS;
  const wait = next - WRITE_BURST * REFILL_MS - now;
  if (wait > 0) return Math.ceil(wait / 1000);
  fullyReplenishedAt = next;
  return 0;
}

/**
 * Middleware for /api/admin/* routes
 * Verifies JWT token and KV session before allowing access
 */
export const onRequest: PagesFunction<Env> = async ({ request, env, next }) => {
  // 1. Extract token from Authorization header
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Authentification requise' }, 401);
  }

  const token = authHeader.substring(7); // Remove "Bearer " prefix

  // 2. Verify JWT signature and expiration
  try {
    const secret = new TextEncoder().encode(env.JWT_SECRET);
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });

    // 3. Check if session exists in KV (not revoked)
    const jti = payload.jti;
    if (!jti || typeof jti !== 'string') {
      return jsonResponse({ error: 'Token invalide' }, 401);
    }

    const sessionExists = await env.SPAF_KV.get(`session:${jti}`);
    if (!sessionExists) {
      return jsonResponse({ error: 'Session expirée ou révoquée' }, 401);
    }

    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      const retryAfter = reserveWrite();
      if (retryAfter > 0) {
        return jsonResponse(
          { error: 'Trop de modifications. Veuillez réessayer dans un instant.' },
          429,
          { 'Retry-After': String(retryAfter), 'X-SPAF-Write': 'not-started' }
        );
      }
    }

    return next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    return jsonResponse({ error: 'Token invalide ou expiré' }, 401);
  }
};
