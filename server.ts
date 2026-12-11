import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  createSessionToken,
  hashPassword,
  requireAuth,
  requireRole,
  verifyPassword,
  type AuthRequest,
} from './server/auth.ts';
import {
  appendActivity,
  buildDashboardStats,
  buildPublicData,
  commitState,
  getFullState,
  isSafeUrl,
  sanitizeUser,
  slugify,
} from './server/db.ts';
import { ERP_PHASE2_BLUEPRINT } from './server/erp.ts';
import type {
  AdminUserPublic,
  ArticleItem,
  CategoryItem,
  ContactMessage,
  DocumentItem,
  GalleryItem,
  MediaLibraryAsset,
  PartnerItem,
  ProjectItem,
  SocialDispatchRecord,
  UserRole,
  ZoneLocality,
} from './src/types/osef.ts';

dotenv.config();

const PORT = 3000;
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const DIST_DIR = path.resolve(process.cwd(), 'dist');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// In-memory rate limiter for public form submissions
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests = 12, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || entry.resetAt < now) {
    rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) {
    return false;
  }
  entry.count += 1;
  return true;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

function getBaseUrl(req: express.Request): string {
  const envUrl = process.env['APP_URL'];
  if (envUrl && envUrl.startsWith('http')) {
    return envUrl.replace(/\/$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  return `${proto}://${host}`;
}

function isSafeExternalWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function dispatchArticleToConfiguredConnectors(
  article: ArticleItem,
  baseUrl: string,
  customMessage?: string,
): Promise<Array<{ platform: SocialDispatchRecord['platform']; ok: boolean; detail: string }>> {
  const articleUrl = `${baseUrl}/publications/${article.slug}`;
  const textBody =
    customMessage?.trim() ||
    `${article.title}\n\n${article.excerpt || article.content.slice(0, 200)}\n\nLire sur le site OSEF-RDC : ${articleUrl}`;
  const results: Array<{ platform: SocialDispatchRecord['platform']; ok: boolean; detail: string }> = [];

  const fbPageId = (process.env['FB_PAGE_ID'] || '').trim();
  const fbToken = (process.env['FB_PAGE_ACCESS_TOKEN'] || '').trim();
  if (fbPageId && fbToken) {
    try {
      const fbRes = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(fbPageId)}/feed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: textBody,
          link: articleUrl,
          access_token: fbToken,
        }),
      });
      if (fbRes.ok) {
        results.push({ platform: 'facebook', ok: true, detail: 'Publié sur la page Facebook.' });
      } else {
        results.push({ platform: 'facebook', ok: false, detail: `Erreur Facebook (${fbRes.status}).` });
      }
    } catch {
      results.push({ platform: 'facebook', ok: false, detail: 'Échec de connexion à Facebook Graph API.' });
    }
  }

  const liOrgUrn = (process.env['LINKEDIN_ORG_URN'] || '').trim();
  const liToken = (process.env['LINKEDIN_ACCESS_TOKEN'] || '').trim();
  if (liOrgUrn && liToken) {
    try {
      const liRes = await fetch('https://api.linkedin.com/v2/ugcPosts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${liToken}`,
          'Content-Type': 'application/json',
          'X-Restli-Protocol-Version': '2.0.0',
        },
        body: JSON.stringify({
          author: liOrgUrn,
          lifecycleState: 'PUBLISHED',
          specificContent: {
            'com.linkedin.ugc.ShareContent': {
              shareCommentary: { text: textBody },
              shareMediaCategory: 'ARTICLE',
              media: [
                {
                  status: 'READY',
                  originalUrl: articleUrl,
                  title: { text: article.title },
                  description: { text: article.excerpt || article.title },
                },
              ],
            },
          },
          visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC' },
        }),
      });
      if (liRes.ok) {
        results.push({ platform: 'linkedin', ok: true, detail: 'Publié sur la page LinkedIn.' });
      } else {
        results.push({ platform: 'linkedin', ok: false, detail: `Erreur LinkedIn (${liRes.status}).` });
      }
    } catch {
      results.push({ platform: 'linkedin', ok: false, detail: 'Échec de connexion à LinkedIn API.' });
    }
  }

  const webhookUrl = (process.env['SOCIAL_WEBHOOK_URL'] || '').trim();
  const webhookSecret = (process.env['SOCIAL_WEBHOOK_SECRET'] || '').trim();
  if (webhookUrl && isSafeExternalWebhookUrl(webhookUrl)) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (webhookSecret) headers['X-Webhook-Secret'] = webhookSecret;
      const whRes = await fetch(webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          event: 'osef.article.published',
          message: textBody,
          article: {
            id: article.id,
            title: article.title,
            slug: article.slug,
            excerpt: article.excerpt,
            url: articleUrl,
            coverImageUrl: article.coverImageUrl
              ? article.coverImageUrl.startsWith('http')
                ? article.coverImageUrl
                : `${baseUrl}${article.coverImageUrl}`
              : undefined,
            publishedAt: article.publishedAt,
          },
        }),
      });
      if (whRes.ok) {
        results.push({ platform: 'webhook', ok: true, detail: 'Transmis au webhook d’automatisation.' });
      } else {
        results.push({ platform: 'webhook', ok: false, detail: `Erreur webhook (${whRes.status}).` });
      }
    } catch {
      results.push({ platform: 'webhook', ok: false, detail: 'Échec de transmission au webhook.' });
    }
  }

  return results;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '8mb' }));

  // Serve uploaded media/documents with safe headers
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      dotfiles: 'deny',
      index: false,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    }),
  );

  // =========================================================================
  // SEO: ROBOTS.TXT & SITEMAP.XML
  // =========================================================================
  app.get('/robots.txt', (req, res) => {
    const baseUrl = getBaseUrl(req);
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /admin/',
        'Disallow: /api/',
        `Sitemap: ${baseUrl}/sitemap.xml`,
      ].join('\n'),
    );
  });

  app.get('/sitemap.xml', async (req, res) => {
    const baseUrl = getBaseUrl(req);
    const state = await getFullState();
    const publicData = buildPublicData(state);

    const staticPaths = [
      '/',
      '/a-propos',
      '/domaines-intervention',
      '/projets',
      '/publications',
      '/partenaires',
      '/galerie',
      '/zones-intervention',
      '/contact',
    ];

    const urls = [
      ...staticPaths.map((p) => ({ loc: `${baseUrl}${p}`, priority: p === '/' ? '1.0' : '0.8' })),
      ...publicData.domains.map((d) => ({
        loc: `${baseUrl}/domaines-intervention/${d.slug}`,
        priority: '0.8',
      })),
      ...publicData.projects.map((p) => ({
        loc: `${baseUrl}/projets/${p.slug}`,
        priority: '0.7',
      })),
      ...publicData.articles.map((a) => ({
        loc: `${baseUrl}/publications/${a.slug}`,
        priority: '0.7',
      })),
    ];

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc.replace(/&/g, '&amp;')}</loc>
    <priority>${u.priority}</priority>
  </url>`,
  )
  .join('\n')}
</urlset>`;

    res.type('application/xml').send(xml);
  });

  // =========================================================================
  // PUBLIC API ROUTES
  // =========================================================================
  app.get('/api/public/site-data', async (_req, res) => {
    try {
      const state = await getFullState();
      res.json(buildPublicData(state));
    } catch (error) {
      console.error('Error loading public site data:', error);
      res.status(500).json({ error: 'Impossible de charger les données publiques.' });
    }
  });

  app.post('/api/public/contact', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`contact:${clientIp}`, 10, 60_000)) {
      res.status(429).json({
        error: 'Trop de requêtes. Veuillez patienter quelques instants avant de réessayer.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    // Antispam honeypot check
    if (typeof body['website'] === 'string' && body['website'].trim() !== '') {
      res.status(200).json({ ok: true });
      return;
    }

    const fullName = String(body['fullName'] ?? '').trim();
    const email = String(body['email'] ?? '').trim();
    const phone = String(body['phone'] ?? '').trim();
    const organization = String(body['organization'] ?? '').trim();
    const requestType = String(body['requestType'] ?? 'information') as ContactMessage['requestType'];
    const subject = String(body['subject'] ?? '').trim();
    const message = String(body['message'] ?? '').trim();

    if (fullName.length < 2 || fullName.length > 120) {
      res.status(400).json({ error: 'Veuillez renseigner votre nom complet.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Adresse email invalide.' });
      return;
    }
    if (subject.length < 3 || subject.length > 200) {
      res.status(400).json({ error: "Veuillez préciser l'objet de votre message." });
      return;
    }
    if (message.length < 10 || message.length > 5000) {
      res.status(400).json({ error: 'Votre message doit contenir entre 10 et 5000 caractères.' });
      return;
    }

    const allowedTypes = ['partenariat', 'information', 'presse', 'orientation', 'autre'];
    const safeType = allowedTypes.includes(requestType) ? requestType : 'information';

    const entry: ContactMessage = {
      id: crypto.randomUUID(),
      fullName,
      email,
      phone: phone.slice(0, 40),
      organization: organization.slice(0, 140),
      requestType: safeType,
      subject,
      message,
      status: 'nouveau',
      createdAt: new Date().toISOString(),
    };

    try {
      await commitState((state) => {
        state.messages.unshift(entry);
      });
      res.status(201).json({
        ok: true,
        referenceId: entry.id.slice(0, 8).toUpperCase(),
        message: 'Votre message a bien été enregistré par le secrétariat OSEF-RDC.',
      });
    } catch (error) {
      console.error('Failed to save contact message:', error);
      res.status(500).json({ error: "Erreur serveur lors de l'enregistrement du message." });
    }
  });

  app.post('/api/public/newsletter/subscribe', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`newsletter:${clientIp}`, 12, 60_000)) {
      res.status(429).json({ error: 'Trop de tentatives. Veuillez réessayer plus tard.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    if (typeof body['website'] === 'string' && body['website'].trim() !== '') {
      res.status(200).json({ ok: true });
      return;
    }

    const email = String(body['email'] ?? '').trim().toLowerCase();
    const fullName = String(body['fullName'] ?? '').trim().slice(0, 120);
    const consent = body['consent'] === true;

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Veuillez saisir une adresse email valide.' });
      return;
    }
    if (!consent) {
      res.status(400).json({
        error: 'Vous devez accepter le consentement pour recevoir les actualités OSEF-RDC.',
      });
      return;
    }

    try {
      let unsubscribeToken = crypto.randomBytes(20).toString('hex');
      await commitState((state) => {
        const existing = state.subscribers.find((s) => s.email.toLowerCase() === email);
        if (existing) {
          existing.status = 'actif';
          existing.consent = true;
          existing.fullName = fullName || existing.fullName;
          existing.unsubscribedAt = undefined;
          unsubscribeToken = existing.unsubscribeToken;
        } else {
          state.subscribers.unshift({
            id: crypto.randomUUID(),
            email,
            fullName: fullName || undefined,
            consent: true,
            status: 'actif',
            unsubscribeToken,
            subscribedAt: new Date().toISOString(),
          });
        }
      });

      res.status(201).json({
        ok: true,
        unsubscribeToken,
        message: 'Inscription confirmée à la lettre d’information OSEF-RDC.',
      });
    } catch (error) {
      console.error('Newsletter subscribe error:', error);
      res.status(500).json({ error: "Impossible d'enregistrer votre inscription." });
    }
  });

  app.post('/api/public/newsletter/unsubscribe', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const token = String(body['token'] ?? '').trim();
    const email = String(body['email'] ?? '').trim().toLowerCase();

    if (!token && !isValidEmail(email)) {
      res.status(400).json({ error: 'Veuillez indiquer votre adresse email ou lien de désinscription.' });
      return;
    }

    try {
      let found = false;
      await commitState((state) => {
        const target = state.subscribers.find((s) =>
          token ? s.unsubscribeToken === token : s.email.toLowerCase() === email,
        );
        if (target) {
          target.status = 'desinscrit';
          target.unsubscribedAt = new Date().toISOString();
          found = true;
        }
      });

      if (!found) {
        res.status(404).json({ error: 'Aucun abonnement actif correspondant trouvé.' });
        return;
      }

      res.json({
        ok: true,
        message: 'Votre désinscription a bien été prise en compte.',
      });
    } catch (error) {
      console.error('Newsletter unsubscribe error:', error);
      res.status(500).json({ error: 'Erreur lors de la désinscription.' });
    }
  });

  // =========================================================================
  // ADMIN AUTH & BOOTSTRAP ROUTES
  // =========================================================================
  app.get('/api/admin/auth-status', async (_req, res) => {
    try {
      const state = await getFullState();
      const envPasscode = (process.env['ADMIN_PASSCODE'] || '').trim();
      res.json({
        initialized: state.users.length > 0 || envPasscode.length > 0,
        hasRegisteredUsers: state.users.length > 0,
        envPasscodeActive: envPasscode.length > 0,
      });
    } catch (error) {
      console.error('Auth status error:', error);
      res.status(500).json({ error: 'Erreur de vérification.' });
    }
  });

  app.post('/api/admin/bootstrap', async (req, res) => {
    const envPasscode = (process.env['ADMIN_PASSCODE'] || '').trim();
    if (envPasscode.length > 0) {
      res.status(403).json({
        error: "L'authentification est gérée par le code d'accès serveur (ADMIN_PASSCODE).",
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const fullName = String(body['fullName'] ?? '').trim();
    const email = String(body['email'] ?? '').trim().toLowerCase();
    const password = String(body['password'] ?? '');

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Le nom complet est requis.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Adresse email invalide.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Le mot de passe doit contenir au moins 8 caractères.' });
      return;
    }

    try {
      const state = await getFullState();
      if (state.users.length > 0) {
        res.status(409).json({
          error: 'Un administrateur est déjà configuré. Utilisez le formulaire de connexion.',
        });
        return;
      }

      const newUserId = crypto.randomUUID();
      const now = new Date().toISOString();
      const updated = await commitState((s) => {
        if (s.users.length > 0) return;
        s.users.push({
          id: newUserId,
          fullName,
          email,
          role: 'super_admin',
          active: true,
          approvalStatus: 'active',
          passwordHash: hashPassword(password),
          createdAt: now,
          lastLoginAt: now,
        });
        appendActivity(s, email, 'Initialisation Super Administrateur', 'utilisateur', fullName);
      });

      const created = updated.users.find((u) => u.id === newUserId);
      if (!created) {
        res.status(409).json({ error: 'Compte déjà initialisé.' });
        return;
      }

      const token = createSessionToken({
        sub: created.id,
        email: created.email,
        fullName: created.fullName,
        role: created.role,
      });

      res.status(201).json({
        token,
        user: sanitizeUser(created),
      });
    } catch (error) {
      console.error('Bootstrap admin error:', error);
      res.status(500).json({ error: "Impossible d'initialiser le compte administrateur." });
    }
  });

  app.post('/api/admin/login', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`login:${clientIp}`, 20, 60_000)) {
      res.status(429).json({ error: 'Trop de tentatives de connexion. Patientez une minute.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const email = String(body['email'] ?? '').trim().toLowerCase();
    const password = String(body['password'] ?? '');
    const envPasscode = (process.env['ADMIN_PASSCODE'] || '').trim();

    if (!password) {
      res.status(400).json({ error: 'Veuillez saisir votre mot de passe.' });
      return;
    }

    try {
      const state = await getFullState();

      // Check registered users first
      const user = state.users.find((u) => u.email.toLowerCase() === email);
      if (user) {
        if (!user.active) {
          const pendingMsg =
            user.approvalStatus === 'pending_approval'
              ? "Votre demande d'accès est en attente d'approbation par le Super Administrateur."
              : user.approvalStatus === 'invited'
                ? "Votre compte n'est pas encore activé. Ouvrez le lien d'invitation envoyé par le Super Administrateur."
                : 'Ce compte est désactivé.';
          res.status(403).json({ error: pendingMsg });
          return;
        }
        const matchesUser = verifyPassword(password, user.passwordHash);
        const matchesEnv =
          envPasscode.length > 0 &&
          password.length === envPasscode.length &&
          crypto.timingSafeEqual(Buffer.from(password), Buffer.from(envPasscode));

        if (!matchesUser && !matchesEnv) {
          res.status(401).json({ error: 'Identifiants incorrects.' });
          return;
        }

        await commitState((s) => {
          const target = s.users.find((u) => u.id === user.id);
          if (target) {
            target.lastLoginAt = new Date().toISOString();
          }
        });

        const token = createSessionToken({
          sub: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
        });

        res.json({ token, user: sanitizeUser(user) });
        return;
      }

      // If ADMIN_PASSCODE is configured and no user matched yet
      if (
        envPasscode.length > 0 &&
        password.length === envPasscode.length &&
        crypto.timingSafeEqual(Buffer.from(password), Buffer.from(envPasscode))
      ) {
        const fallbackEmail = email || state.settings.email;
        const token = createSessionToken({
          sub: 'env-super-admin',
          email: fallbackEmail,
          fullName: 'Direction Exécutive OSEF-RDC',
          role: 'super_admin',
        });
        res.json({
          token,
          user: {
            id: 'env-super-admin',
            fullName: 'Direction Exécutive OSEF-RDC',
            email: fallbackEmail,
            role: 'super_admin',
            active: true,
            createdAt: new Date().toISOString(),
          },
        });
        return;
      }

      res.status(401).json({ error: 'Identifiants incorrects.' });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ error: 'Erreur serveur lors de la connexion.' });
    }
  });

  app.post('/api/admin/reset-with-token', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const email = String(body['email'] ?? '').trim().toLowerCase();
    const resetToken = String(body['resetToken'] ?? '').trim();
    const newPassword = String(body['newPassword'] ?? '');

    if (!isValidEmail(email) || !resetToken || newPassword.length < 8) {
      res.status(400).json({
        error: 'Email, jeton de réinitialisation et nouveau mot de passe (8+ caractères) requis.',
      });
      return;
    }

    const tokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');

    try {
      let updatedUser = false;
      await commitState((state) => {
        const user = state.users.find((u) => u.email.toLowerCase() === email);
        if (
          user &&
          user.resetTokenHash &&
          user.resetTokenExpiresAt &&
          user.resetTokenExpiresAt > Date.now() &&
          crypto.timingSafeEqual(Buffer.from(user.resetTokenHash), Buffer.from(tokenHash))
        ) {
          user.passwordHash = hashPassword(newPassword);
          user.resetTokenHash = undefined;
          user.resetTokenExpiresAt = undefined;
          appendActivity(state, user.email, 'Mot de passe réinitialisé', 'utilisateur', user.fullName);
          updatedUser = true;
        }
      });

      if (!updatedUser) {
        res.status(400).json({ error: 'Jeton de réinitialisation invalide ou expiré.' });
        return;
      }

      res.json({ ok: true, message: 'Mot de passe mis à jour. Vous pouvez maintenant vous connecter.' });
    } catch (error) {
      console.error('Reset password error:', error);
      res.status(500).json({ error: 'Erreur lors de la réinitialisation.' });
    }
  });

  app.post('/api/admin/request-access', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`request-access:${clientIp}`, 10, 60_000)) {
      res.status(429).json({ error: 'Trop de demandes envoyées. Veuillez patienter.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const fullName = String(body['fullName'] ?? '').trim().slice(0, 120);
    const email = String(body['email'] ?? '').trim().toLowerCase();
    const requestedRoleRaw = String(body['requestedRole'] ?? 'editor');
    const requestNote = String(body['requestNote'] ?? '').trim().slice(0, 400);

    if (fullName.length < 2 || !isValidEmail(email)) {
      res.status(400).json({ error: 'Nom complet et adresse email valide requis.' });
      return;
    }

    const allowedRequestedRoles: UserRole[] = ['editor', 'comm_manager'];
    const role: UserRole = allowedRequestedRoles.includes(requestedRoleRaw as UserRole)
      ? (requestedRoleRaw as UserRole)
      : 'editor';

    try {
      const state = await getFullState();
      if (state.users.length === 0) {
        res.status(400).json({
          error: "Aucun Super Administrateur n'est encore configuré. Initialisez d'abord le premier compte.",
        });
        return;
      }

      const existing = state.users.find((u) => u.email.toLowerCase() === email);
      if (!existing) {
        await commitState((s) => {
          if (s.users.some((u) => u.email.toLowerCase() === email)) return;
          s.users.push({
            id: crypto.randomUUID(),
            fullName,
            email,
            role,
            active: false,
            approvalStatus: 'pending_approval',
            requestNote: requestNote || undefined,
            passwordHash: '',
            createdAt: new Date().toISOString(),
          });
          appendActivity(
            s,
            email,
            "Demande d'accès personnel",
            'utilisateur',
            `${fullName} (en attente d'approbation)`,
          );
        });
      }

      res.status(201).json({
        ok: true,
        message:
          "Votre demande d'accès a été enregistrée. Le Super Administrateur l'examinera et vous transmettra votre lien d'activation.",
      });
    } catch (error) {
      console.error('Request access error:', error);
      res.status(500).json({ error: "Impossible d'enregistrer la demande." });
    }
  });

  app.post('/api/admin/accept-invite', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`accept-invite:${clientIp}`, 15, 60_000)) {
      res.status(429).json({ error: 'Trop de tentatives. Patientez une minute.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const email = String(body['email'] ?? '').trim().toLowerCase();
    const inviteToken = String(body['inviteToken'] ?? '').trim();
    const password = String(body['password'] ?? '');

    if (!isValidEmail(email) || inviteToken.length < 16 || password.length < 8) {
      res.status(400).json({
        error: "Email valide, lien/jeton d'invitation et mot de passe (8+ caractères) requis.",
      });
      return;
    }

    const tokenHash = crypto.createHash('sha256').update(inviteToken).digest('hex');

    try {
      let activatedUser: AdminUserPublic | null = null;
      await commitState((s) => {
        const user = s.users.find((u) => u.email.toLowerCase() === email);
        if (
          user &&
          user.inviteTokenHash &&
          user.inviteTokenExpiresAt &&
          user.inviteTokenExpiresAt > Date.now() &&
          user.inviteTokenHash.length === tokenHash.length &&
          crypto.timingSafeEqual(Buffer.from(user.inviteTokenHash), Buffer.from(tokenHash))
        ) {
          user.passwordHash = hashPassword(password);
          user.active = true;
          user.approvalStatus = 'active';
          user.inviteTokenHash = undefined;
          user.inviteTokenExpiresAt = undefined;
          user.lastLoginAt = new Date().toISOString();
          appendActivity(s, user.email, "Activation via lien d'invitation", 'utilisateur', user.fullName);
          activatedUser = sanitizeUser(user);
        }
      });

      if (!activatedUser) {
        res.status(400).json({
          error: "Lien d'invitation invalide ou expiré. Demandez un nouveau lien au Super Administrateur.",
        });
        return;
      }

      const safeUser = activatedUser as AdminUserPublic;
      const token = createSessionToken({
        sub: safeUser.id,
        email: safeUser.email,
        fullName: safeUser.fullName,
        role: safeUser.role,
      });

      res.json({ token, user: safeUser });
    } catch (error) {
      console.error('Accept invite error:', error);
      res.status(500).json({ error: "Erreur lors de l'activation du compte." });
    }
  });

  app.get('/api/admin/me', requireAuth, (req: AuthRequest, res) => {
    res.json({ user: req.adminUser });
  });

  app.post('/api/admin/change-password', requireAuth, async (req: AuthRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const currentPassword = String(body['currentPassword'] ?? '');
    const newPassword = String(body['newPassword'] ?? '');

    if (newPassword.length < 8) {
      res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 8 caractères.' });
      return;
    }

    try {
      let changed = false;
      await commitState((state) => {
        const user = state.users.find((u) => u.id === req.adminUser!.sub);
        if (!user) return;
        if (!verifyPassword(currentPassword, user.passwordHash)) {
          return;
        }
        user.passwordHash = hashPassword(newPassword);
        appendActivity(state, user.email, 'Modification du mot de passe', 'utilisateur', user.fullName);
        changed = true;
      });

      if (!changed) {
        res.status(400).json({ error: 'Mot de passe actuel incorrect.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Change password error:', error);
      res.status(500).json({ error: 'Erreur lors du changement de mot de passe.' });
    }
  });

  // =========================================================================
  // PROTECTED ADMIN DATA & CRUD ROUTES
  // =========================================================================
  app.get('/api/admin/overview', requireAuth, async (req: AuthRequest, res) => {
    try {
      const state = await getFullState();
      const isSuperAdmin = req.adminUser!.role === 'super_admin';
      const canSeeMessages = ['super_admin', 'admin', 'comm_manager'].includes(req.adminUser!.role);

      res.json({
        stats: buildDashboardStats(state),
        settings: state.settings,
        institutionalSections: [...state.institutionalSections].sort((a, b) => a.order - b.order),
        domains: state.domains,
        categories: state.categories,
        projects: state.projects,
        articles: state.articles,
        partners: state.partners,
        gallery: state.gallery,
        documents: state.documents,
        zones: state.zones,
        messages: canSeeMessages ? state.messages : [],
        subscribers: canSeeMessages ? state.subscribers : [],
        users: isSuperAdmin ? state.users.map(sanitizeUser) : [],
        erpBlueprint: ERP_PHASE2_BLUEPRINT,
      });
    } catch (error) {
      console.error('Admin overview error:', error);
      res.status(500).json({ error: 'Erreur lors du chargement du tableau de bord.' });
    }
  });

  // Upload media/PDF safely inside UPLOADS_DIR
  app.post(
    '/api/admin/upload',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager', 'editor']),
    async (req: AuthRequest, res) => {
      const body = req.body as Record<string, unknown>;
      const fileName = String(body['fileName'] ?? '');
      const base64Data = String(body['base64Data'] ?? '');

      if (!fileName || !base64Data) {
        res.status(400).json({ error: 'Fichier manquant.' });
        return;
      }

      const ext = path.extname(fileName).toLowerCase();
      const allowedExts = ['.png', '.jpg', '.jpeg', '.webp', '.pdf'];
      if (!allowedExts.includes(ext)) {
        res.status(400).json({
          error: 'Format non autorisé. Formats acceptés : PNG, JPG, WEBP, PDF.',
        });
        return;
      }

      const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      const buffer = Buffer.from(cleanBase64 || '', 'base64');
      if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
        res.status(400).json({ error: 'La taille du fichier doit être inférieure à 5 Mo.' });
        return;
      }

      const safeBaseName = slugify(path.basename(fileName, ext)) || 'fichier';
      const finalName = `${safeBaseName}-${Date.now()}${ext}`;
      const resolvedPath = path.resolve(UPLOADS_DIR, finalName);

      if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Chemin de fichier invalide.' });
        return;
      }

      try {
        fs.writeFileSync(resolvedPath, buffer);
        res.status(201).json({ url: `/uploads/${finalName}`, fileName: finalName });
      } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({ error: 'Erreur lors de la sauvegarde du fichier.' });
      }
    },
  );

  // Enhanced Media Library inventory (official recovered photos + institutional + uploads)
  app.get(
    '/api/admin/media-library',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager', 'editor']),
    async (_req, res) => {
      try {
        const state = await getFullState();
        const assets: MediaLibraryAsset[] = [];

        const computeUsages = (assetUrl: string): string[] => {
          const usages: string[] = [];
          if (state.settings.logoUrl === assetUrl) {
            usages.push('Logo officiel');
          }
          state.domains.forEach((d) => {
            if (d.imageUrl === assetUrl) usages.push(`Domaine ${d.number}`);
          });
          state.gallery.forEach((g) => {
            if (g.mediaUrl === assetUrl) usages.push(`Galerie : ${g.title}`);
          });
          state.articles.forEach((a) => {
            if (a.coverImageUrl === assetUrl) usages.push(`Publication : ${a.title}`);
          });
          state.projects.forEach((p) => {
            if (p.coverImageUrl === assetUrl || p.galleryImages.includes(assetUrl)) {
              usages.push(`Projet : ${p.title}`);
            }
          });
          state.partners.forEach((pt) => {
            if (pt.logoUrl === assetUrl) usages.push(`Partenaire : ${pt.name}`);
          });
          return usages;
        };

        const scanDir = (
          dirPath: string,
          urlPrefix: string,
          source: MediaLibraryAsset['source'],
          filterFn?: (fileName: string) => boolean,
        ) => {
          if (!fs.existsSync(dirPath)) return;
          const entries = fs.readdirSync(dirPath, { withFileTypes: true });
          for (const entry of entries) {
            if (!entry.isFile()) continue;
            if (filterFn && !filterFn(entry.name)) continue;
            const ext = path.extname(entry.name).toLowerCase();
            if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) continue;
            const fullPath = path.join(dirPath, entry.name);
            const stat = fs.statSync(fullPath);
            const url = `${urlPrefix}/${entry.name}`;
            assets.push({
              id: `${source}-${entry.name}`,
              fileName: entry.name,
              url,
              source,
              sizeBytes: stat.size,
              extension: ext.replace('.', '').toUpperCase(),
              usages: computeUsages(url),
            });
          }
        };

        scanDir(
          path.resolve(process.cwd(), 'src/assets/images/osef-official'),
          '/src/assets/images/osef-official',
          'officiel',
        );
        scanDir(
          path.resolve(process.cwd(), 'public/assets/aistudio'),
          '/assets/aistudio',
          'officiel',
          (name) => name === 'LOGO_2a70fda1.jpeg',
        );
        scanDir(
          path.resolve(process.cwd(), 'src/assets/images'),
          '/src/assets/images',
          'institutionnel',
          (name) => !name.startsWith('apercu_'),
        );
        scanDir(UPLOADS_DIR, '/uploads', 'importe');

        res.json({ assets });
      } catch (err) {
        console.error('Media library scan error:', err);
        res.status(500).json({ error: 'Erreur lors du chargement de la médiathèque.' });
      }
    },
  );

  app.delete(
    '/api/admin/media-library/:fileName',
    requireAuth,
    requireRole(['super_admin', 'admin']),
    async (req: AuthRequest, res) => {
      const safeName = path.basename(String(req.params['fileName'] ?? ''));
      if (!safeName) {
        res.status(400).json({ error: 'Nom de fichier invalide.' });
        return;
      }
      const targetPath = path.resolve(UPLOADS_DIR, safeName);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Chemin de fichier non autorisé.' });
        return;
      }
      if (!fs.existsSync(targetPath)) {
        res.status(404).json({ error: 'Fichier introuvable dans les médias importés.' });
        return;
      }
      try {
        fs.unlinkSync(targetPath);
        await commitState((state) => {
          appendActivity(
            state,
            req.adminUser!.email,
            'Suppression fichier médiathèque',
            'média',
            safeName,
          );
        });
        res.json({ ok: true });
      } catch (err) {
        console.error('Media delete error:', err);
        res.status(500).json({ error: 'Impossible de supprimer le fichier.' });
      }
    },
  );

  // Settings
  app.put(
    '/api/admin/settings',
    requireAuth,
    requireRole(['super_admin', 'admin']),
    async (req: AuthRequest, res) => {
      const body = req.body as Record<string, unknown>;
      const logoUrl = String(body['logoUrl'] ?? '');
      if (!isSafeUrl(logoUrl)) {
        res.status(400).json({ error: 'URL de logo invalide.' });
        return;
      }
      const social = (body['socialLinks'] as Record<string, unknown>) || {};
      for (const key of ['facebook', 'linkedin', 'twitter', 'whatsapp']) {
        if (!isSafeUrl(String(social[key] ?? ''))) {
          res.status(400).json({ error: `Lien social invalide (${key}).` });
          return;
        }
      }

      const updated = await commitState((state) => {
        state.settings = {
          ...state.settings,
          orgName: String(body['orgName'] ?? state.settings.orgName).trim(),
          acronym: String(body['acronym'] ?? state.settings.acronym).trim(),
          slogan: String(body['slogan'] ?? state.settings.slogan).trim(),
          foundedDate: String(body['foundedDate'] ?? state.settings.foundedDate).trim(),
          headquarters: String(body['headquarters'] ?? state.settings.headquarters).trim(),
          executiveDirector: String(
            body['executiveDirector'] ?? state.settings.executiveDirector,
          ).trim(),
          email: String(body['email'] ?? state.settings.email).trim(),
          phone: String(body['phone'] ?? state.settings.phone).trim(),
          interventionProvinces: String(
            body['interventionProvinces'] ?? state.settings.interventionProvinces,
          ).trim(),
          logoUrl: logoUrl.trim(),
          heroTitle: String(body['heroTitle'] ?? state.settings.heroTitle).trim(),
          heroSubtitle: String(body['heroSubtitle'] ?? state.settings.heroSubtitle).trim(),
          seoTitle: String(body['seoTitle'] ?? state.settings.seoTitle).trim(),
          seoDescription: String(body['seoDescription'] ?? state.settings.seoDescription).trim(),
          collaborationTitle: String(
            body['collaborationTitle'] ?? state.settings.collaborationTitle,
          ).trim(),
          collaborationText: String(
            body['collaborationText'] ?? state.settings.collaborationText,
          ).trim(),
          socialLinks: {
            facebook: String(social['facebook'] ?? '').trim(),
            linkedin: String(social['linkedin'] ?? '').trim(),
            twitter: String(social['twitter'] ?? '').trim(),
            whatsapp: String(social['whatsapp'] ?? '').trim(),
          },
        };
        appendActivity(state, req.adminUser!.email, 'Mise à jour des paramètres', 'paramètres', state.settings.acronym);
      });
      res.json({ settings: updated.settings });
    },
  );

  // Institutional sections (/a-propos CMS)
  app.put(
    '/api/admin/institutional-sections/:id',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const body = req.body as Record<string, unknown>;
      const title = String(body['title'] ?? '').trim();
      const content = String(body['content'] ?? '').trim();

      let found = false;
      const updated = await commitState((state) => {
        const sec = state.institutionalSections.find((s) => s.id === id);
        if (!sec) return;
        if (title) sec.title = title;
        sec.content = content;
        sec.isConfigured = content.length > 0;
        sec.updatedAt = new Date().toISOString();
        found = true;
        appendActivity(state, req.adminUser!.email, 'Édition rubrique institutionnelle', 'page', sec.title);
      });

      if (!found) {
        res.status(404).json({ error: 'Section introuvable.' });
        return;
      }
      res.json({ sections: updated.institutionalSections });
    },
  );

  // Intervention domains
  app.put(
    '/api/admin/domains/:id',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const body = req.body as Record<string, unknown>;
      const imageUrl = String(body['imageUrl'] ?? '');
      if (!isSafeUrl(imageUrl)) {
        res.status(400).json({ error: "URL d'image invalide." });
        return;
      }

      let found = false;
      const updated = await commitState((state) => {
        const dom = state.domains.find((d) => d.id === id);
        if (!dom) return;
        dom.title = String(body['title'] ?? dom.title).trim();
        dom.shortDescription = String(body['shortDescription'] ?? dom.shortDescription).trim();
        dom.presentation = String(body['presentation'] ?? dom.presentation).trim();
        if (Array.isArray(body['objectives'])) {
          dom.objectives = body['objectives'].map((o) => String(o).trim()).filter(Boolean);
        }
        if (Array.isArray(body['axes'])) {
          dom.axes = body['axes'].map((a) => String(a).trim()).filter(Boolean);
        }
        if (imageUrl.trim()) dom.imageUrl = imageUrl.trim();
        dom.updatedAt = new Date().toISOString();
        found = true;
        appendActivity(state, req.adminUser!.email, "Mise à jour domaine d'intervention", 'domaine', dom.title);
      });

      if (!found) {
        res.status(404).json({ error: 'Domaine introuvable.' });
        return;
      }
      res.json({ domains: updated.domains });
    },
  );

  // Categories CRUD
  app.post(
    '/api/admin/categories',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager']),
    async (req: AuthRequest, res) => {
      const body = req.body as Record<string, unknown>;
      const name = String(body['name'] ?? '').trim();
      const description = String(body['description'] ?? '').trim();
      if (!name) {
        res.status(400).json({ error: 'Le nom de la catégorie est requis.' });
        return;
      }
      const item: CategoryItem = {
        id: crypto.randomUUID(),
        slug: slugify(name),
        name,
        description,
      };
      const updated = await commitState((state) => {
        state.categories.push(item);
        appendActivity(state, req.adminUser!.email, 'Création catégorie', 'catégorie', item.name);
      });
      res.status(201).json({ category: item, categories: updated.categories });
    },
  );

  app.delete(
    '/api/admin/categories/:id',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const updated = await commitState((state) => {
        const target = state.categories.find((c) => c.id === id);
        state.categories = state.categories.filter((c) => c.id !== id);
        if (target) {
          appendActivity(state, req.adminUser!.email, 'Suppression catégorie', 'catégorie', target.name);
        }
      });
      res.json({ categories: updated.categories });
    },
  );

  // Projects CRUD
  app.post(
    '/api/admin/projects',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager', 'editor']),
    async (req: AuthRequest, res) => {
      const body = req.body as Record<string, unknown>;
      const title = String(body['title'] ?? '').trim();
      const coverImageUrl = String(body['coverImageUrl'] ?? '').trim();
      if (title.length < 3) {
        res.status(400).json({ error: 'Le titre du projet est requis.' });
        return;
      }
      if (!isSafeUrl(coverImageUrl)) {
        res.status(400).json({ error: "URL d'image de couverture invalide." });
        return;
      }
      const now = new Date().toISOString();
      const baseSlug = slugify(title) || `projet-${Date.now()}`;
      const project: ProjectItem = {
        id: crypto.randomUUID(),
        slug: `${baseSlug}-${Date.now().toString(36).slice(-4)}`,
        title,
        status: (body['status'] as ProjectItem['status']) || 'en_cours',
        domainSlug: String(body['domainSlug'] ?? 'protection-enfant'),
        zone: String(body['zone'] ?? 'Sud-Kivu'),
        locality: String(body['locality'] ?? 'Uvira').trim(),
        startDate: String(body['startDate'] ?? now.slice(0, 10)),
        endDate: String(body['endDate'] ?? '').trim() || undefined,
        summary: String(body['summary'] ?? '').trim(),
        description: String(body['description'] ?? '').trim(),
        documentedResults: Array.isArray(body['documentedResults'])
          ? body['documentedResults'].map((r) => String(r).trim()).filter(Boolean)
          : [],
        partnerIds: Array.isArray(body['partnerIds'])
          ? body['partnerIds'].map((p) => String(p))
          : [],
        coverImageUrl,
        galleryImages: Array.isArray(body['galleryImages'])
          ? body['galleryImages'].map((g) => String(g).trim()).filter((g) => isSafeUrl(g))
          : [],
        documentIds: Array.isArray(body['documentIds'])
          ? body['documentIds'].map((d) => String(d))
          : [],
        published: body['published'] !== false,
        createdAt: now,
        updatedAt: now,
      };

      const updated = await commitState((state) => {
        state.projects.unshift(project);
        appendActivity(state, req.adminUser!.email, 'Création projet', 'projet', project.title);
      });
      res.status(201).json({ project, projects: updated.projects });
    },
  );

  app.put(
    '/api/admin/projects/:id',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager', 'editor']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const body = req.body as Record<string, unknown>;
      const coverImageUrl = String(body['coverImageUrl'] ?? '').trim();
      if (!isSafeUrl(coverImageUrl)) {
        res.status(400).json({ error: "URL d'image invalide." });
        return;
      }

      let found = false;
      const updated = await commitState((state) => {
        const proj = state.projects.find((p) => p.id === id);
        if (!proj) return;
        proj.title = String(body['title'] ?? proj.title).trim();
        proj.status = (body['status'] as ProjectItem['status']) || proj.status;
        proj.domainSlug = String(body['domainSlug'] ?? proj.domainSlug);
        proj.zone = String(body['zone'] ?? proj.zone);
        proj.locality = String(body['locality'] ?? proj.locality).trim();
        proj.startDate = String(body['startDate'] ?? proj.startDate);
        proj.endDate = String(body['endDate'] ?? '').trim() || undefined;
        proj.summary = String(body['summary'] ?? proj.summary).trim();
        proj.description = String(body['description'] ?? proj.description).trim();
        if (Array.isArray(body['documentedResults'])) {
          proj.documentedResults = body['documentedResults'].map((r) => String(r).trim()).filter(Boolean);
        }
        if (Array.isArray(body['partnerIds'])) {
          proj.partnerIds = body['partnerIds'].map((p) => String(p));
        }
        if (Array.isArray(body['documentIds'])) {
          proj.documentIds = body['documentIds'].map((d) => String(d));
        }
        proj.coverImageUrl = coverImageUrl;
        if (typeof body['published'] === 'boolean') proj.published = body['published'];
        proj.updatedAt = new Date().toISOString();
        found = true;
        appendActivity(state, req.adminUser!.email, 'Modification projet', 'projet', proj.title);
      });

      if (!found) {
        res.status(404).json({ error: 'Projet introuvable.' });
        return;
      }
      res.json({ projects: updated.projects });
    },
  );

  app.delete(
    '/api/admin/projects/:id',
    requireAuth,
    requireRole(['super_admin', 'admin']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const updated = await commitState((state) => {
        const target = state.projects.find((p) => p.id === id);
        state.projects = state.projects.filter((p) => p.id !== id);
        if (target) {
          appendActivity(state, req.adminUser!.email, 'Suppression projet', 'projet', target.title);
        }
      });
      res.json({ projects: updated.projects });
    },
  );

  // Articles / Publications CRUD
  app.post(
    '/api/admin/articles',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager', 'editor']),
    async (req: AuthRequest, res) => {
      const body = req.body as Record<string, unknown>;
      const title = String(body['title'] ?? '').trim();
      const coverImageUrl = String(body['coverImageUrl'] ?? '').trim();
      if (title.length < 3) {
        res.status(400).json({ error: "Le titre de l'article est requis." });
        return;
      }
      if (!isSafeUrl(coverImageUrl)) {
        res.status(400).json({ error: "URL d'image de couverture invalide." });
        return;
      }

      const now = new Date().toISOString();
      const article: ArticleItem = {
        id: crypto.randomUUID(),
        slug: `${slugify(title) || 'publication'}-${Date.now().toString(36).slice(-4)}`,
        title,
        categoryId: String(body['categoryId'] ?? 'cat-actualites'),
        excerpt: String(body['excerpt'] ?? '').trim(),
        content: String(body['content'] ?? '').trim(),
        coverImageUrl,
        authorName: String(body['authorName'] ?? req.adminUser!.fullName).trim(),
        documentId: String(body['documentId'] ?? '').trim() || undefined,
        seoTitle: String(body['seoTitle'] ?? '').trim() || undefined,
        seoDescription: String(body['seoDescription'] ?? '').trim() || undefined,
        published: body['published'] !== false,
        publishedAt: String(body['publishedAt'] ?? now.slice(0, 10)),
        createdAt: now,
        updatedAt: now,
      };

      const autoPublishSocial = body['autoPublishSocial'] === true;

      let updated = await commitState((state) => {
        state.articles.unshift(article);
        appendActivity(state, req.adminUser!.email, 'Publication article', 'article', article.title);
      });

      let socialResults: Array<{ platform: SocialDispatchRecord['platform']; ok: boolean; detail: string }> = [];
      if (autoPublishSocial && article.published) {
        socialResults = await dispatchArticleToConfiguredConnectors(article, getBaseUrl(req));
        const succeeded = socialResults.filter((r) => r.ok);
        if (succeeded.length > 0) {
          updated = await commitState((state) => {
            const target = state.articles.find((a) => a.id === article.id);
            if (!target) return;
            target.socialDispatches = [
              ...succeeded.map((r) => ({
                id: crypto.randomUUID(),
                platform: r.platform,
                mode: 'auto_api' as const,
                dispatchedAt: new Date().toISOString(),
                note: r.detail,
              })),
              ...(target.socialDispatches || []),
            ];
            appendActivity(
              state,
              req.adminUser!.email,
              'Diffusion automatique réseaux sociaux',
              'article',
              `${article.title} (${succeeded.map((s) => s.platform).join(', ')})`,
            );
          });
        }
      }

      res.status(201).json({ article, articles: updated.articles, socialResults });
    },
  );

  // Social publishing connectors & dispatch
  app.get(
    '/api/admin/social/connectors',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager', 'editor']),
    (_req, res) => {
      const webhookUrl = (process.env['SOCIAL_WEBHOOK_URL'] || '').trim();
      res.json({
        facebookConfigured: Boolean(
          (process.env['FB_PAGE_ID'] || '').trim() &&
            (process.env['FB_PAGE_ACCESS_TOKEN'] || '').trim(),
        ),
        linkedinConfigured: Boolean(
          (process.env['LINKEDIN_ORG_URN'] || '').trim() &&
            (process.env['LINKEDIN_ACCESS_TOKEN'] || '').trim(),
        ),
        webhookConfigured: Boolean(webhookUrl && isSafeExternalWebhookUrl(webhookUrl)),
      });
    },
  );

  app.post(
    '/api/admin/articles/:id/publish-social',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager', 'editor']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const body = req.body as Record<string, unknown>;
      const mode = body['mode'] === 'auto_api' ? 'auto_api' : 'manuel';
      const customMessage = String(body['customMessage'] ?? '').trim();

      const state = await getFullState();
      const article = state.articles.find((a) => a.id === id);
      if (!article) {
        res.status(404).json({ error: 'Article introuvable.' });
        return;
      }

      if (mode === 'manuel') {
        const platform = String(body['platform'] ?? 'facebook') as SocialDispatchRecord['platform'];
        const allowed = ['facebook', 'linkedin', 'twitter', 'whatsapp'];
        if (!allowed.includes(platform)) {
          res.status(400).json({ error: 'Plateforme non reconnue.' });
          return;
        }
        const updated = await commitState((s) => {
          const target = s.articles.find((a) => a.id === id);
          if (!target) return;
          target.socialDispatches = [
            {
              id: crypto.randomUUID(),
              platform,
              mode: 'manuel',
              dispatchedAt: new Date().toISOString(),
            },
            ...(target.socialDispatches || []),
          ];
          appendActivity(s, req.adminUser!.email, `Partage ${platform}`, 'article', target.title);
        });
        res.json({ ok: true, articles: updated.articles });
        return;
      }

      if (!article.published) {
        res.status(400).json({ error: 'Publiez d’abord l’article sur le site avant sa diffusion API.' });
        return;
      }

      const results = await dispatchArticleToConfiguredConnectors(
        article,
        getBaseUrl(req),
        customMessage,
      );
      if (results.length === 0) {
        res.status(400).json({
          error:
            'Aucun connecteur API réseau social configuré côté serveur (FB_PAGE_ID/FB_PAGE_ACCESS_TOKEN, LINKEDIN_ORG_URN/LINKEDIN_ACCESS_TOKEN ou SOCIAL_WEBHOOK_URL).',
        });
        return;
      }

      const succeeded = results.filter((r) => r.ok);
      if (succeeded.length > 0) {
        await commitState((s) => {
          const target = s.articles.find((a) => a.id === id);
          if (!target) return;
          target.socialDispatches = [
            ...succeeded.map((r) => ({
              id: crypto.randomUUID(),
              platform: r.platform,
              mode: 'auto_api' as const,
              dispatchedAt: new Date().toISOString(),
              note: r.detail,
            })),
            ...(target.socialDispatches || []),
          ];
          appendActivity(
            s,
            req.adminUser!.email,
            'Diffusion automatique réseaux sociaux',
            'article',
            `${target.title} (${succeeded.map((x) => x.platform).join(', ')})`,
          );
        });
      }

      res.json({ ok: succeeded.length > 0, results });
    },
  );

  app.put(
    '/api/admin/articles/:id',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager', 'editor']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const body = req.body as Record<string, unknown>;
      const coverImageUrl = String(body['coverImageUrl'] ?? '').trim();
      if (!isSafeUrl(coverImageUrl)) {
        res.status(400).json({ error: "URL d'image invalide." });
        return;
      }

      let found = false;
      const updated = await commitState((state) => {
        const art = state.articles.find((a) => a.id === id);
        if (!art) return;
        art.title = String(body['title'] ?? art.title).trim();
        art.categoryId = String(body['categoryId'] ?? art.categoryId);
        art.excerpt = String(body['excerpt'] ?? art.excerpt).trim();
        art.content = String(body['content'] ?? art.content).trim();
        art.coverImageUrl = coverImageUrl;
        art.authorName = String(body['authorName'] ?? art.authorName).trim();
        art.documentId = String(body['documentId'] ?? '').trim() || undefined;
        art.seoTitle = String(body['seoTitle'] ?? '').trim() || undefined;
        art.seoDescription = String(body['seoDescription'] ?? '').trim() || undefined;
        if (typeof body['published'] === 'boolean') art.published = body['published'];
        if (body['publishedAt']) art.publishedAt = String(body['publishedAt']);
        art.updatedAt = new Date().toISOString();
        found = true;
        appendActivity(state, req.adminUser!.email, 'Modification article', 'article', art.title);
      });

      if (!found) {
        res.status(404).json({ error: 'Article introuvable.' });
        return;
      }
      res.json({ articles: updated.articles });
    },
  );

  app.delete(
    '/api/admin/articles/:id',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const updated = await commitState((state) => {
        const target = state.articles.find((a) => a.id === id);
        state.articles = state.articles.filter((a) => a.id !== id);
        if (target) {
          appendActivity(state, req.adminUser!.email, 'Suppression article', 'article', target.title);
        }
      });
      res.json({ articles: updated.articles });
    },
  );

  // Partners CRUD
  app.post(
    '/api/admin/partners',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager']),
    async (req: AuthRequest, res) => {
      const body = req.body as Record<string, unknown>;
      const name = String(body['name'] ?? '').trim();
      const logoUrl = String(body['logoUrl'] ?? '').trim();
      const websiteUrl = String(body['websiteUrl'] ?? '').trim();
      if (!name) {
        res.status(400).json({ error: 'Le nom du partenaire est requis.' });
        return;
      }
      if (!isSafeUrl(logoUrl) || !isSafeUrl(websiteUrl)) {
        res.status(400).json({ error: 'URL de logo ou de site web invalide.' });
        return;
      }

      const partner: PartnerItem = {
        id: crypto.randomUUID(),
        name,
        category: (body['category'] as PartnerItem['category']) || 'technique',
        description: String(body['description'] ?? '').trim(),
        logoUrl,
        websiteUrl,
        published: body['published'] !== false,
        createdAt: new Date().toISOString(),
      };

      const updated = await commitState((state) => {
        state.partners.unshift(partner);
        appendActivity(state, req.adminUser!.email, 'Ajout partenaire', 'partenaire', partner.name);
      });
      res.status(201).json({ partner, partners: updated.partners });
    },
  );

  app.put(
    '/api/admin/partners/:id',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const body = req.body as Record<string, unknown>;
      const logoUrl = String(body['logoUrl'] ?? '').trim();
      const websiteUrl = String(body['websiteUrl'] ?? '').trim();
      if (!isSafeUrl(logoUrl) || !isSafeUrl(websiteUrl)) {
        res.status(400).json({ error: 'URL invalide.' });
        return;
      }

      const updated = await commitState((state) => {
        const p = state.partners.find((item) => item.id === id);
        if (!p) return;
        p.name = String(body['name'] ?? p.name).trim();
        p.category = (body['category'] as PartnerItem['category']) || p.category;
        p.description = String(body['description'] ?? p.description).trim();
        p.logoUrl = logoUrl;
        p.websiteUrl = websiteUrl;
        if (typeof body['published'] === 'boolean') p.published = body['published'];
        appendActivity(state, req.adminUser!.email, 'Modification partenaire', 'partenaire', p.name);
      });
      res.json({ partners: updated.partners });
    },
  );

  app.delete(
    '/api/admin/partners/:id',
    requireAuth,
    requireRole(['super_admin', 'admin']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const updated = await commitState((state) => {
        const target = state.partners.find((p) => p.id === id);
        state.partners = state.partners.filter((p) => p.id !== id);
        if (target) {
          appendActivity(state, req.adminUser!.email, 'Suppression partenaire', 'partenaire', target.name);
        }
      });
      res.json({ partners: updated.partners });
    },
  );

  // Gallery CRUD
  app.post(
    '/api/admin/gallery',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager', 'editor']),
    async (req: AuthRequest, res) => {
      const body = req.body as Record<string, unknown>;
      const title = String(body['title'] ?? '').trim();
      const mediaUrl = String(body['mediaUrl'] ?? '').trim();
      if (!title || !mediaUrl || !isSafeUrl(mediaUrl)) {
        res.status(400).json({ error: 'Titre et URL média valides requis.' });
        return;
      }

      const item: GalleryItem = {
        id: crypto.randomUUID(),
        title,
        description: String(body['description'] ?? '').trim(),
        mediaType: body['mediaType'] === 'video' ? 'video' : 'photo',
        mediaUrl,
        activityType: (body['activityType'] as GalleryItem['activityType']) || 'terrain',
        projectId: String(body['projectId'] ?? '').trim() || undefined,
        location: String(body['location'] ?? '').trim() || undefined,
        capturedDate: String(body['capturedDate'] ?? '').trim() || undefined,
        published: body['published'] !== false,
        createdAt: new Date().toISOString(),
      };

      const updated = await commitState((state) => {
        state.gallery.unshift(item);
        appendActivity(state, req.adminUser!.email, 'Ajout média galerie', 'galerie', item.title);
      });
      res.status(201).json({ item, gallery: updated.gallery });
    },
  );

  app.put(
    '/api/admin/gallery/reorder',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager', 'editor']),
    async (req: AuthRequest, res) => {
      const body = req.body as Record<string, unknown>;
      const id = String(body['id'] ?? '').trim();
      const direction = String(body['direction'] ?? '').trim();

      if (!id || !['up', 'down', 'top'].includes(direction)) {
        res.status(400).json({ error: 'Paramètres de réorganisation invalides.' });
        return;
      }

      let moved = false;
      const updated = await commitState((state) => {
        const index = state.gallery.findIndex((g) => g.id === id);
        if (index === -1) return;
        const [item] = state.gallery.splice(index, 1);
        if (!item) return;
        if (direction === 'top') {
          state.gallery.unshift(item);
        } else if (direction === 'up') {
          state.gallery.splice(Math.max(0, index - 1), 0, item);
        } else {
          state.gallery.splice(Math.min(state.gallery.length, index + 1), 0, item);
        }
        moved = true;
        appendActivity(state, req.adminUser!.email, 'Réorganisation galerie', 'galerie', item.title);
      });

      if (!moved) {
        res.status(404).json({ error: 'Média introuvable.' });
        return;
      }
      res.json({ gallery: updated.gallery });
    },
  );

  app.put(
    '/api/admin/gallery/:id',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager', 'editor']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const body = req.body as Record<string, unknown>;
      const mediaUrl = body['mediaUrl'] !== undefined ? String(body['mediaUrl']).trim() : undefined;
      if (mediaUrl !== undefined && (!mediaUrl || !isSafeUrl(mediaUrl))) {
        res.status(400).json({ error: 'URL média invalide.' });
        return;
      }

      let found = false;
      const updated = await commitState((state) => {
        const item = state.gallery.find((g) => g.id === id);
        if (!item) return;
        if (body['title'] !== undefined) item.title = String(body['title']).trim() || item.title;
        if (body['description'] !== undefined) item.description = String(body['description']).trim();
        if (body['mediaType'] === 'photo' || body['mediaType'] === 'video') {
          item.mediaType = body['mediaType'];
        }
        if (mediaUrl) item.mediaUrl = mediaUrl;
        if (body['activityType'] !== undefined) {
          item.activityType = body['activityType'] as GalleryItem['activityType'];
        }
        if (body['location'] !== undefined) {
          item.location = String(body['location']).trim() || undefined;
        }
        if (body['projectId'] !== undefined) {
          item.projectId = String(body['projectId']).trim() || undefined;
        }
        if (typeof body['published'] === 'boolean') {
          item.published = body['published'];
        }
        found = true;
        appendActivity(state, req.adminUser!.email, 'Modification média galerie', 'galerie', item.title);
      });

      if (!found) {
        res.status(404).json({ error: 'Média introuvable.' });
        return;
      }
      res.json({ gallery: updated.gallery });
    },
  );

  app.delete(
    '/api/admin/gallery/:id',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const updated = await commitState((state) => {
        const target = state.gallery.find((g) => g.id === id);
        state.gallery = state.gallery.filter((g) => g.id !== id);
        if (target) {
          appendActivity(state, req.adminUser!.email, 'Suppression média', 'galerie', target.title);
        }
      });
      res.json({ gallery: updated.gallery });
    },
  );

  // Documents CRUD
  app.post(
    '/api/admin/documents',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager', 'editor']),
    async (req: AuthRequest, res) => {
      const body = req.body as Record<string, unknown>;
      const title = String(body['title'] ?? '').trim();
      const fileUrl = String(body['fileUrl'] ?? '').trim();
      if (!title || !fileUrl || !isSafeUrl(fileUrl)) {
        res.status(400).json({ error: 'Titre et URL de document valides requis.' });
        return;
      }

      const doc: DocumentItem = {
        id: crypto.randomUUID(),
        title,
        description: String(body['description'] ?? '').trim(),
        fileUrl,
        fileType: String(body['fileType'] ?? 'PDF'),
        category: String(body['category'] ?? 'Rapport institutionnel'),
        published: body['published'] !== false,
        createdAt: new Date().toISOString(),
      };

      const updated = await commitState((state) => {
        state.documents.unshift(doc);
        appendActivity(state, req.adminUser!.email, 'Ajout document', 'document', doc.title);
      });
      res.status(201).json({ document: doc, documents: updated.documents });
    },
  );

  app.delete(
    '/api/admin/documents/:id',
    requireAuth,
    requireRole(['super_admin', 'admin']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const updated = await commitState((state) => {
        const target = state.documents.find((d) => d.id === id);
        state.documents = state.documents.filter((d) => d.id !== id);
        if (target) {
          appendActivity(state, req.adminUser!.email, 'Suppression document', 'document', target.title);
        }
      });
      res.json({ documents: updated.documents });
    },
  );

  // Zones CRUD
  app.post(
    '/api/admin/zones',
    requireAuth,
    requireRole(['super_admin', 'admin']),
    async (req: AuthRequest, res) => {
      const body = req.body as Record<string, unknown>;
      const name = String(body['name'] ?? '').trim();
      if (!name) {
        res.status(400).json({ error: 'Nom de la localité requis.' });
        return;
      }
      const zone: ZoneLocality = {
        id: crypto.randomUUID(),
        province: (body['province'] as ZoneLocality['province']) || 'Sud-Kivu',
        name,
        role: String(body['role'] ?? "Zone d'intervention").trim(),
        notes: String(body['notes'] ?? '').trim(),
        active: body['active'] !== false,
      };
      const updated = await commitState((state) => {
        state.zones.push(zone);
        appendActivity(state, req.adminUser!.email, 'Ajout zone intervention', 'zone', zone.name);
      });
      res.status(201).json({ zone, zones: updated.zones });
    },
  );

  app.delete(
    '/api/admin/zones/:id',
    requireAuth,
    requireRole(['super_admin', 'admin']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const updated = await commitState((state) => {
        state.zones = state.zones.filter((z) => z.id !== id);
      });
      res.json({ zones: updated.zones });
    },
  );

  // Contact Messages management
  app.put(
    '/api/admin/messages/:id',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const body = req.body as Record<string, unknown>;
      const status = String(body['status'] ?? 'lu') as ContactMessage['status'];

      const updated = await commitState((state) => {
        const msg = state.messages.find((m) => m.id === id);
        if (msg) {
          msg.status = status;
        }
      });
      res.json({ messages: updated.messages });
    },
  );

  app.delete(
    '/api/admin/messages/:id',
    requireAuth,
    requireRole(['super_admin', 'admin']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const updated = await commitState((state) => {
        state.messages = state.messages.filter((m) => m.id !== id);
        appendActivity(state, req.adminUser!.email, 'Suppression message', 'message', id);
      });
      res.json({ messages: updated.messages });
    },
  );

  // Newsletter subscribers management
  app.put(
    '/api/admin/subscribers/:id',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const body = req.body as Record<string, unknown>;
      const status = body['status'] === 'desinscrit' ? 'desinscrit' : 'actif';

      const updated = await commitState((state) => {
        const sub = state.subscribers.find((s) => s.id === id);
        if (sub) {
          sub.status = status;
          sub.unsubscribedAt = status === 'desinscrit' ? new Date().toISOString() : undefined;
        }
      });
      res.json({ subscribers: updated.subscribers });
    },
  );

  app.delete(
    '/api/admin/subscribers/:id',
    requireAuth,
    requireRole(['super_admin', 'admin']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const updated = await commitState((state) => {
        state.subscribers = state.subscribers.filter((s) => s.id !== id);
      });
      res.json({ subscribers: updated.subscribers });
    },
  );

  // Users & RBAC management (Super Admin only)
  app.post(
    '/api/admin/users',
    requireAuth,
    requireRole(['super_admin']),
    async (req: AuthRequest, res) => {
      const body = req.body as Record<string, unknown>;
      const fullName = String(body['fullName'] ?? '').trim();
      const email = String(body['email'] ?? '').trim().toLowerCase();
      const password = String(body['password'] ?? '');
      const role = String(body['role'] ?? 'editor') as UserRole;

      const allowedRoles: UserRole[] = ['super_admin', 'admin', 'comm_manager', 'editor'];
      if (!fullName || !isValidEmail(email) || password.length < 8 || !allowedRoles.includes(role)) {
        res.status(400).json({
          error: 'Nom complet, email valide, rôle valide et mot de passe (8+ caractères) requis.',
        });
        return;
      }

      const state = await getFullState();
      if (state.users.some((u) => u.email.toLowerCase() === email)) {
        res.status(409).json({ error: 'Un utilisateur avec cet email existe déjà.' });
        return;
      }

      const newUserId = crypto.randomUUID();
      const updated = await commitState((s) => {
        s.users.push({
          id: newUserId,
          fullName,
          email,
          role,
          active: true,
          approvalStatus: 'active',
          passwordHash: hashPassword(password),
          createdAt: new Date().toISOString(),
        });
        appendActivity(s, req.adminUser!.email, 'Création utilisateur', 'utilisateur', `${fullName} (${role})`);
      });
      res.status(201).json({ users: updated.users.map(sanitizeUser) });
    },
  );

  app.post(
    '/api/admin/users/invite',
    requireAuth,
    requireRole(['super_admin']),
    async (req: AuthRequest, res) => {
      const body = req.body as Record<string, unknown>;
      const fullName = String(body['fullName'] ?? '').trim().slice(0, 120);
      const email = String(body['email'] ?? '').trim().toLowerCase();
      const role = String(body['role'] ?? 'editor') as UserRole;

      const allowedRoles: UserRole[] = ['super_admin', 'admin', 'comm_manager', 'editor'];
      if (!fullName || !isValidEmail(email) || !allowedRoles.includes(role)) {
        res.status(400).json({ error: 'Nom complet, adresse email valide et rôle requis.' });
        return;
      }

      const rawToken = crypto.randomBytes(24).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = Date.now() + 1000 * 60 * 60 * 48; // 48 hours

      const updated = await commitState((s) => {
        const existing = s.users.find((u) => u.email.toLowerCase() === email);
        if (existing) {
          existing.fullName = fullName;
          existing.role = role;
          existing.active = false;
          existing.approvalStatus = 'invited';
          existing.inviteTokenHash = tokenHash;
          existing.inviteTokenExpiresAt = expiresAt;
          appendActivity(s, req.adminUser!.email, 'Renvoi lien invitation', 'utilisateur', `${fullName} (${email})`);
          return;
        }
        s.users.push({
          id: crypto.randomUUID(),
          fullName,
          email,
          role,
          active: false,
          approvalStatus: 'invited',
          passwordHash: '',
          inviteTokenHash: tokenHash,
          inviteTokenExpiresAt: expiresAt,
          createdAt: new Date().toISOString(),
        });
        appendActivity(s, req.adminUser!.email, 'Création lien invitation', 'utilisateur', `${fullName} (${role})`);
      });

      const invitePath = `/admin/login?invite=${encodeURIComponent(rawToken)}&email=${encodeURIComponent(email)}`;
      res.status(201).json({
        ok: true,
        email,
        inviteToken: rawToken,
        invitePath,
        expiresInHours: 48,
        users: updated.users.map(sanitizeUser),
      });
    },
  );

  app.post(
    '/api/admin/users/:id/approve',
    requireAuth,
    requireRole(['super_admin']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const body = req.body as Record<string, unknown>;
      const requestedRole = body['role'] as UserRole | undefined;
      const allowedRoles: UserRole[] = ['super_admin', 'admin', 'comm_manager', 'editor'];

      const rawToken = crypto.randomBytes(24).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = Date.now() + 1000 * 60 * 60 * 48;

      let targetEmail = '';
      const updated = await commitState((s) => {
        const u = s.users.find((item) => item.id === id);
        if (!u) return;
        if (requestedRole && allowedRoles.includes(requestedRole)) {
          u.role = requestedRole;
        }
        u.active = false;
        u.approvalStatus = 'invited';
        u.inviteTokenHash = tokenHash;
        u.inviteTokenExpiresAt = expiresAt;
        targetEmail = u.email;
        appendActivity(s, req.adminUser!.email, 'Approbation demande accès', 'utilisateur', `${u.fullName} (${u.role})`);
      });

      if (!targetEmail) {
        res.status(404).json({ error: 'Utilisateur introuvable.' });
        return;
      }

      const invitePath = `/admin/login?invite=${encodeURIComponent(rawToken)}&email=${encodeURIComponent(targetEmail)}`;
      res.json({
        ok: true,
        email: targetEmail,
        inviteToken: rawToken,
        invitePath,
        expiresInHours: 48,
        users: updated.users.map(sanitizeUser),
      });
    },
  );

  app.put(
    '/api/admin/users/:id',
    requireAuth,
    requireRole(['super_admin']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const body = req.body as Record<string, unknown>;
      const role = body['role'] as UserRole | undefined;
      const active = body['active'] as boolean | undefined;

      const updated = await commitState((s) => {
        const u = s.users.find((item) => item.id === id);
        if (!u) return;
        if (role && ['super_admin', 'admin', 'comm_manager', 'editor'].includes(role)) {
          u.role = role;
        }
        if (typeof active === 'boolean') {
          u.active = active;
          if (active) {
            u.approvalStatus = 'active';
          }
        }
        appendActivity(s, req.adminUser!.email, 'Modification rôle utilisateur', 'utilisateur', u.fullName);
      });
      res.json({ users: updated.users.map(sanitizeUser) });
    },
  );

  app.post(
    '/api/admin/users/:id/issue-reset-token',
    requireAuth,
    requireRole(['super_admin']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const rawToken = crypto.randomBytes(16).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      let targetEmail = '';
      await commitState((s) => {
        const u = s.users.find((item) => item.id === id);
        if (!u) return;
        u.resetTokenHash = tokenHash;
        u.resetTokenExpiresAt = Date.now() + 1000 * 60 * 30; // 30 mins
        targetEmail = u.email;
        appendActivity(s, req.adminUser!.email, 'Émission jeton réinitialisation', 'utilisateur', u.email);
      });

      if (!targetEmail) {
        res.status(404).json({ error: 'Utilisateur introuvable.' });
        return;
      }

      res.json({ ok: true, email: targetEmail, resetToken: rawToken, expiresInMinutes: 30 });
    },
  );

  app.delete(
    '/api/admin/users/:id',
    requireAuth,
    requireRole(['super_admin']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      if (id === req.adminUser!.sub) {
        res.status(400).json({ error: 'Vous ne pouvez pas supprimer votre propre compte actif.' });
        return;
      }
      const updated = await commitState((s) => {
        const target = s.users.find((u) => u.id === id);
        s.users = s.users.filter((u) => u.id !== id);
        if (target) {
          appendActivity(s, req.adminUser!.email, 'Suppression utilisateur', 'utilisateur', target.email);
        }
      });
      res.json({ users: updated.users.map(sanitizeUser) });
    },
  );

  // ERP Phase 2 scaffold route
  app.get(
    '/api/admin/erp/blueprint',
    requireAuth,
    requireRole(['super_admin', 'admin']),
    (_req, res) => {
      res.json({ modules: ERP_PHASE2_BLUEPRINT });
    },
  );

  // =========================================================================
  // VITE DEV MIDDLEWARE OR PRODUCTION STATIC SERVING
  // =========================================================================
  const isProd = process.env['NODE_ENV'] === 'production' && fs.existsSync(DIST_DIR);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OSEF-RDC institutional platform listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
