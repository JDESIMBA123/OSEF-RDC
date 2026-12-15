import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { UserRole } from '../src/types/osef.ts';
import {
  getFullState,
  type DatabaseState,
  type StoredAdminSession,
  type StoredAdminUser,
} from './db.ts';

const SESSION_SECRET =
  process.env['SESSION_SECRET'] || crypto.randomBytes(32).toString('hex');

export const SESSION_COOKIE_NAME = 'osef_admin_session';

export interface SessionPayload {
  sub: string;
  email: string;
  fullName: string;
  role: UserRole;
  sv?: number;
  exp: number;
}

export interface AuthRequest extends Request {
  adminUser?: SessionPayload;
  authSessionId?: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateOpaqueSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function createPersistentAdminSession(
  state: DatabaseState,
  user: StoredAdminUser,
): string {
  const rawToken = generateOpaqueSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date().toISOString();
  const sessionVersion = user.sessionVersion ?? 1;
  user.sessionVersion = sessionVersion;

  if (!Array.isArray(state.adminSessions)) {
    state.adminSessions = [];
  }

  const nextSession: StoredAdminSession = {
    id: crypto.randomUUID(),
    tokenHash,
    userId: user.id,
    email: user.email,
    role: user.role,
    sessionVersion,
    createdAt: now,
    lastUsedAt: now,
  };

  // Keep valid sessions for this user (up to 15 concurrent devices)
  const existingForUser = state.adminSessions.filter((s) => s.userId === user.id);
  const others = state.adminSessions.filter((s) => s.userId !== user.id);
  const keptForUser = [nextSession, ...existingForUser].slice(0, 15);
  state.adminSessions = [...keptForUser, ...others];

  return rawToken;
}

export function revokeUserSessions(
  state: DatabaseState,
  userId: string,
  bumpVersion = true,
): void {
  const user = state.users.find((u) => u.id === userId);
  if (user && bumpVersion) {
    user.sessionVersion = (user.sessionVersion ?? 1) + 1;
  }
  if (Array.isArray(state.adminSessions)) {
    state.adminSessions = state.adminSessions.filter((s) => s.userId !== userId);
  }
}

export function createSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 365 * 5,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

export function setAdminSessionCookie(res: Response, rawToken: string): void {
  const maxAgeSeconds = 60 * 60 * 24 * 365 * 5; // 5 years (stays active until logout or Super Admin disconnect)
  res.append(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

export function clearAdminSessionCookie(res: Response): void {
  res.append(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

export function extractRequestAuthToken(req: Request): {
  token: string | null;
  source: 'bearer' | 'cookie' | null;
} {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer) return { token: bearer, source: 'bearer' };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken && cookieToken.trim()) {
    return { token: cookieToken.trim(), source: 'cookie' };
  }
  return { token: null, source: null };
}

function isSameOriginOrCustomHeader(req: Request): boolean {
  const customHeader = req.headers['x-requested-with'];
  if (customHeader === 'OSEF-Admin' || customHeader === 'XMLHttpRequest') {
    return true;
  }
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return parsed.host.toLowerCase() === host;
  } catch {
    return false;
  }
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const { token, source } = extractRequestAuthToken(req);
  if (!token || !source) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }

  // CSRF safeguard when authenticating via HttpOnly cookie on state-changing requests
  if (
    source === 'cookie' &&
    !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase()) &&
    !isSameOriginOrCustomHeader(req)
  ) {
    res.status(403).json({ error: 'Requête non autorisée (vérification d’origine).' });
    return;
  }

  try {
    const state = await getFullState();
    const tokenHash = hashSessionToken(token);
    const sessions = state.adminSessions || [];
    const session = sessions.find(
      (s) =>
        s.tokenHash.length === tokenHash.length &&
        crypto.timingSafeEqual(Buffer.from(s.tokenHash), Buffer.from(tokenHash)),
    );

    if (session) {
      if (session.userId === 'env-super-admin') {
        req.adminUser = {
          sub: 'env-super-admin',
          email: session.email,
          fullName: 'Direction Exécutive OSEF-RDC',
          role: 'super_admin',
          sv: session.sessionVersion,
          exp: Number.MAX_SAFE_INTEGER,
        };
        req.authSessionId = session.id;
        next();
        return;
      }

      const dbUser = state.users.find((u) => u.id === session.userId);
      if (
        !dbUser ||
        !dbUser.active ||
        (dbUser.approvalStatus && dbUser.approvalStatus !== 'active') ||
        session.sessionVersion !== (dbUser.sessionVersion ?? 1)
      ) {
        if (source === 'cookie') {
          clearAdminSessionCookie(res);
        }
        res.status(401).json({
          error: 'Votre session a été déconnectée ou désactivée par le Super Administrateur.',
        });
        return;
      }

      req.adminUser = {
        sub: dbUser.id,
        email: dbUser.email,
        fullName: dbUser.fullName,
        role: dbUser.role,
        sv: dbUser.sessionVersion ?? 1,
        exp: Number.MAX_SAFE_INTEGER,
      };
      req.authSessionId = session.id;
      next();
      return;
    }

    // Fallback for signed stateless token (e.g. env-super-admin)
    const payload = verifySessionToken(token);
    if (!payload) {
      if (source === 'cookie') {
        clearAdminSessionCookie(res);
      }
      res.status(401).json({ error: 'Session invalide ou expirée.' });
      return;
    }

    if (payload.sub !== 'env-super-admin') {
      const dbUser = state.users.find((u) => u.id === payload.sub);
      if (
        !dbUser ||
        !dbUser.active ||
        (dbUser.approvalStatus && dbUser.approvalStatus !== 'active') ||
        (payload.sv ?? 1) !== (dbUser.sessionVersion ?? 1)
      ) {
        if (source === 'cookie') {
          clearAdminSessionCookie(res);
        }
        res.status(401).json({
          error: 'Votre session a été déconnectée ou désactivée par le Super Administrateur.',
        });
        return;
      }
      req.adminUser = {
        sub: dbUser.id,
        email: dbUser.email,
        fullName: dbUser.fullName,
        role: dbUser.role,
        sv: dbUser.sessionVersion ?? 1,
        exp: payload.exp,
      };
      next();
      return;
    }

    req.adminUser = payload;
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    res.status(500).json({ error: 'Erreur de vérification de session.' });
  }
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.adminUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    if (!allowedRoles.includes(req.adminUser.role)) {
      res.status(403).json({
        error: 'Permissions insuffisantes pour effectuer cette action.',
      });
      return;
    }
    next();
  };
}
