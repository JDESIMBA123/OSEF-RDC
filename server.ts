import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import nodemailer from 'nodemailer';
import { createServer as createViteServer } from 'vite';
import {
  clearAdminSessionCookie,
  createPersistentAdminSession,
  createSessionToken,
  extractRequestAuthToken,
  hashPassword,
  hashSessionToken,
  requireAuth,
  requireRole,
  revokeUserSessions,
  setAdminSessionCookie,
  verifyPassword,
  type AuthRequest,
  type SessionPayload,
} from './server/auth.ts';
import {
  appendActivity,
  buildDashboardStats,
  buildPublicData,
  commitState,
  getFullState,
  isSafeUrl,
  resolveUserSocialPermissions,
  sanitizeSocialAccount,
  sanitizeUser,
  slugify,
  type DatabaseState,
  type ServerIntegrations,
  type StoredOrganizationSocialAccount,
} from './server/db.ts';
import { ERP_PHASE2_BLUEPRINT } from './server/erp.ts';
import type {
  AdminUserPublic,
  ArticleItem,
  CategoryItem,
  ContactMessage,
  DocumentItem,
  GalleryItem,
  IntegrationConnectorStatus,
  MediaLibraryAsset,
  NewsletterCampaign,
  NewsletterTemplateStyle,
  PartnerItem,
  ProjectItem,
  SocialDispatchHistoryEntry,
  SocialDispatchRecord,
  SocialPermissions,
  SocialPlatform,
  SocialPublishRequest,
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

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getEffectiveIntegrations(state: DatabaseState): ServerIntegrations {
  const saved = state.serverIntegrations || {};
  const envPort = Number(process.env['SMTP_PORT']);
  return {
    fbPageId: (process.env['FB_PAGE_ID'] || saved.fbPageId || '').trim(),
    fbPageAccessToken: (process.env['FB_PAGE_ACCESS_TOKEN'] || saved.fbPageAccessToken || '').trim(),
    linkedinOrgUrn: (process.env['LINKEDIN_ORG_URN'] || saved.linkedinOrgUrn || '').trim(),
    linkedinAccessToken: (
      process.env['LINKEDIN_ACCESS_TOKEN'] ||
      saved.linkedinAccessToken ||
      ''
    ).trim(),
    socialWebhookUrl: (process.env['SOCIAL_WEBHOOK_URL'] || saved.socialWebhookUrl || '').trim(),
    socialWebhookSecret: (
      process.env['SOCIAL_WEBHOOK_SECRET'] ||
      saved.socialWebhookSecret ||
      ''
    ).trim(),
    smtpHost: (process.env['SMTP_HOST'] || saved.smtpHost || '').trim(),
    smtpPort: Number.isFinite(envPort) && envPort > 0 ? envPort : saved.smtpPort || 587,
    smtpSecure:
      process.env['SMTP_SECURE'] !== undefined
        ? process.env['SMTP_SECURE'] === 'true'
        : Boolean(saved.smtpSecure),
    smtpUser: (process.env['SMTP_USER'] || saved.smtpUser || '').trim(),
    smtpPass: (process.env['SMTP_PASS'] || saved.smtpPass || '').trim(),
    smtpFrom: (process.env['SMTP_FROM'] || saved.smtpFrom || '').trim(),
    resendApiKey: (process.env['RESEND_API_KEY'] || saved.resendApiKey || '').trim(),
  };
}

function getConnectorStatusSummary(state: DatabaseState): IntegrationConnectorStatus {
  const eff = getEffectiveIntegrations(state);
  const accounts = getEffectiveOrganizationSocialAccounts(state).filter((a) => a.active);
  const webhookValid = Boolean(eff.socialWebhookUrl && isSafeExternalWebhookUrl(eff.socialWebhookUrl));
  const fbAcc = accounts.find((a) => a.platform === 'facebook');
  const liAcc = accounts.find((a) => a.platform === 'linkedin');
  const whAcc = accounts.find((a) => a.platform === 'webhook');
  return {
    facebookConfigured: Boolean((eff.fbPageId && eff.fbPageAccessToken) || fbAcc),
    facebookPageIdHint: fbAcc?.externalId || eff.fbPageId || undefined,
    linkedinConfigured: Boolean((eff.linkedinOrgUrn && eff.linkedinAccessToken) || liAcc),
    linkedinUrnHint: liAcc?.externalId || eff.linkedinOrgUrn || undefined,
    webhookConfigured: Boolean(webhookValid || whAcc),
    smtpConfigured: Boolean(eff.smtpHost && eff.smtpUser && eff.smtpPass),
    smtpHostHint: eff.smtpHost || undefined,
    smtpFromHint: eff.smtpFrom || eff.smtpUser || undefined,
    resendConfigured: Boolean(eff.resendApiKey),
  };
}

const inFlightSocialDispatches = new Set<string>();

function getUserEffectivePermissions(
  state: DatabaseState,
  sessionUser: SessionPayload,
): SocialPermissions {
  if (sessionUser.sub === 'env-super-admin') {
    return resolveUserSocialPermissions('super_admin');
  }
  const dbUser = state.users.find((u) => u.id === sessionUser.sub);
  if (!dbUser) {
    return resolveUserSocialPermissions(sessionUser.role);
  }
  return resolveUserSocialPermissions(dbUser.role, dbUser.socialPermissions);
}

function getEffectiveOrganizationSocialAccounts(
  state: DatabaseState,
): StoredOrganizationSocialAccount[] {
  const list: StoredOrganizationSocialAccount[] = [...(state.socialAccounts || [])];
  const envFbId = (process.env['FB_PAGE_ID'] || '').trim();
  const envFbToken = (process.env['FB_PAGE_ACCESS_TOKEN'] || '').trim();
  if (envFbId && envFbToken && !list.some((a) => a.platform === 'facebook' && a.externalId === envFbId)) {
    list.push({
      id: 'env-acc-facebook',
      platform: 'facebook',
      accountName: `Page Facebook (${envFbId})`,
      externalId: envFbId,
      pageUrl: `https://www.facebook.com/${encodeURIComponent(envFbId)}`,
      active: true,
      connectedByUserId: 'env',
      connectedByName: 'Configuration Serveur',
      connectedByEmail: state.settings.email,
      connectedAt: new Date(0).toISOString(),
      accessToken: envFbToken,
      isEnvManaged: true,
    });
  }
  const envLiUrn = (process.env['LINKEDIN_ORG_URN'] || '').trim();
  const envLiToken = (process.env['LINKEDIN_ACCESS_TOKEN'] || '').trim();
  if (envLiUrn && envLiToken && !list.some((a) => a.platform === 'linkedin' && a.externalId === envLiUrn)) {
    list.push({
      id: 'env-acc-linkedin',
      platform: 'linkedin',
      accountName: 'Page LinkedIn OSEF-RDC',
      externalId: envLiUrn,
      active: true,
      connectedByUserId: 'env',
      connectedByName: 'Configuration Serveur',
      connectedByEmail: state.settings.email,
      connectedAt: new Date(0).toISOString(),
      accessToken: envLiToken,
      isEnvManaged: true,
    });
  }
  const envWhUrl = (process.env['SOCIAL_WEBHOOK_URL'] || '').trim();
  if (
    envWhUrl &&
    isSafeExternalWebhookUrl(envWhUrl) &&
    !list.some((a) => a.platform === 'webhook' && a.externalId === envWhUrl)
  ) {
    list.push({
      id: 'env-acc-webhook',
      platform: 'webhook',
      accountName: 'Webhook multi-réseaux (Serveur)',
      externalId: envWhUrl,
      active: true,
      connectedByUserId: 'env',
      connectedByName: 'Configuration Serveur',
      connectedByEmail: state.settings.email,
      connectedAt: new Date(0).toISOString(),
      webhookSecret: (process.env['SOCIAL_WEBHOOK_SECRET'] || '').trim() || undefined,
      isEnvManaged: true,
    });
  }
  return list;
}

function filterAccountsForPermissions(
  accounts: StoredOrganizationSocialAccount[],
  perms: SocialPermissions,
): StoredOrganizationSocialAccount[] {
  if (perms.allowedSocialAccountIds === 'all') return accounts;
  const allowed = new Set(perms.allowedSocialAccountIds);
  return accounts.filter((a) => allowed.has(a.id));
}

function rfc3986Encode(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function buildTwitterOAuth1Header(
  method: string,
  url: string,
  consumerKey: string,
  consumerSecret: string,
  token: string,
  tokenSecret: string,
): string {
  const oauthParams: Record<string, string> = {
    oauth_consumer_key: consumerKey,
    oauth_nonce: crypto.randomBytes(16).toString('hex'),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_token: token,
    oauth_version: '1.0',
  };
  const paramString = Object.keys(oauthParams)
    .sort()
    .map((k) => `${rfc3986Encode(k)}=${rfc3986Encode(oauthParams[k]!)}`)
    .join('&');
  const baseString = `${method.toUpperCase()}&${rfc3986Encode(url)}&${rfc3986Encode(paramString)}`;
  const signingKey = `${rfc3986Encode(consumerSecret)}&${rfc3986Encode(tokenSecret)}`;
  const signature = crypto.createHmac('sha1', signingKey).update(baseString).digest('base64');
  const headerParams: Record<string, string> = { ...oauthParams, oauth_signature: signature };
  return (
    'OAuth ' +
    Object.keys(headerParams)
      .sort()
      .map((k) => `${rfc3986Encode(k)}="${rfc3986Encode(headerParams[k]!)}"`)
      .join(', ')
  );
}

function resolvePublicAssetUrl(rawUrl: string | undefined, baseUrl: string): string {
  if (!rawUrl || !rawUrl.trim()) return '';
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  return `${baseUrl}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

function renderNewsletterHtml(
  campaign: NewsletterCampaign,
  state: DatabaseState,
  baseUrl: string,
  unsubscribeToken?: string,
): string {
  const settings = state.settings;
  const logoAbs = resolvePublicAssetUrl(settings.logoUrl, baseUrl);
  const heroAbs = resolvePublicAssetUrl(campaign.heroImageUrl, baseUrl);
  const ctaHref = campaign.ctaUrl.startsWith('http')
    ? campaign.ctaUrl
    : `${baseUrl}${campaign.ctaUrl.startsWith('/') ? '' : '/'}${campaign.ctaUrl || 'publications'}`;
  const unsubUrl = unsubscribeToken
    ? `${baseUrl}/newsletter/desinscription?token=${encodeURIComponent(unsubscribeToken)}`
    : `${baseUrl}/newsletter/desinscription`;

  const featured = campaign.featuredArticleIds
    .map((id) => state.articles.find((a) => a.id === id))
    .filter((a): a is ArticleItem => Boolean(a));

  const categoryNameFor = (catId: string) =>
    state.categories.find((c) => c.id === catId)?.name || 'Actualité';

  const bodyParagraphs = campaign.mainBody
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 12px 0;color:#334155;font-size:14px;line-height:1.65;">${escapeHtml(p)}</p>`,
    )
    .join('');

  const style: NewsletterTemplateStyle = campaign.templateStyle || 'classique_osef';
  const todayFormatted = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  // MODEL 1: JOURNAL HEBDOMADAIRE (inspiré du modèle éditorial Newspaper)
  if (style === 'journal_hebdo') {
    const rightColumnArticles = featured.slice(0, 2);
    const extraArticles = featured.slice(2);

    const rightColumnHtml = rightColumnArticles
      .map((art) => {
        const artUrl = `${baseUrl}/publications/${encodeURIComponent(art.slug)}`;
        const thumb = resolvePublicAssetUrl(art.coverImageUrl, baseUrl);
        return `
        <div style="margin-bottom:16px;padding-bottom:14px;border-bottom:1px solid #cbd5e1;">
          ${thumb ? `<img src="${escapeHtml(thumb)}" alt="${escapeHtml(art.title)}" width="210" style="display:block;width:100%;max-height:115px;object-fit:cover;margin-bottom:8px;border-left:4px solid #1B6B4A;" />` : ''}
          <p style="margin:0 0 4px 0;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#1B6B4A;">${escapeHtml(categoryNameFor(art.categoryId))} · ${escapeHtml(art.publishedAt)}</p>
          <a href="${escapeHtml(artUrl)}" style="display:block;font-family:Georgia,serif;font-size:15px;font-weight:700;color:#0F3460;text-decoration:none;line-height:1.3;margin-bottom:6px;">${escapeHtml(art.title)}</a>
          <p style="margin:0 0 6px 0;font-size:12px;color:#475569;line-height:1.5;">${escapeHtml((art.excerpt || art.content).slice(0, 120))}...</p>
          <a href="${escapeHtml(artUrl)}" style="font-size:12px;font-weight:700;color:#0F3460;text-decoration:underline;">Lire l'article →</a>
        </div>`;
      })
      .join('');

    const extraArticlesHtml = extraArticles.length
      ? `<tr><td style="padding:0 24px 20px 24px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:2px solid #0F3460;padding-top:14px;">
            <tr>
              ${extraArticles
                .map((art) => {
                  const artUrl = `${baseUrl}/publications/${encodeURIComponent(art.slug)}`;
                  return `<td valign="top" style="width:${Math.round(100 / extraArticles.length)}%;padding:0 8px 0 0;">
                    <p style="margin:0 0 4px 0;font-size:10px;font-weight:700;color:#1B6B4A;text-transform:uppercase;">${escapeHtml(categoryNameFor(art.categoryId))}</p>
                    <a href="${escapeHtml(artUrl)}" style="display:block;font-family:Georgia,serif;font-size:14px;font-weight:700;color:#0F3460;text-decoration:none;margin-bottom:4px;">${escapeHtml(art.title)}</a>
                    <p style="margin:0;font-size:12px;color:#475569;line-height:1.45;">${escapeHtml((art.excerpt || '').slice(0, 100))}</p>
                  </td>`;
                })
                .join('')}
            </tr>
          </table>
        </td></tr>`
      : '';

    return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(campaign.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#e2e8f0;font-family:Inter,Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(campaign.preheader || campaign.subject)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#e2e8f0;padding:24px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="620" cellspacing="0" cellpadding="0" style="max-width:620px;width:100%;background:#ffffff;border:1px solid #cbd5e1;">
          <!-- Masthead Journal -->
          <tr>
            <td style="padding:20px 24px 12px 24px;border-top:5px solid #0F3460;text-align:center;">
              ${logoAbs ? `<img src="${escapeHtml(logoAbs)}" alt="${escapeHtml(settings.acronym)}" height="40" style="display:inline-block;vertical-align:middle;margin-right:10px;" />` : ''}
              <span style="font-family:Georgia,serif;font-size:28px;font-weight:800;letter-spacing:0.06em;color:#0F3460;vertical-align:middle;">LE JOURNAL <span style="color:#1B6B4A;">${escapeHtml(settings.acronym)}</span></span>
            </td>
          </tr>
          <!-- Rubric Bar -->
          <tr>
            <td style="background:#1B6B4A;padding:8px 16px;color:#ffffff;font-size:11px;font-weight:600;text-align:center;letter-spacing:0.04em;">
              • Protection de l'Enfant &nbsp;&nbsp;• Droits des Femmes &nbsp;&nbsp;• Gouvernance Locale &nbsp;&nbsp;• Action Humanitaire
            </td>
          </tr>
          <!-- Date & Edition Bar -->
          <tr>
            <td style="padding:8px 24px;border-bottom:2px solid #0F3460;background:#f8fafc;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size:11px;font-weight:700;color:#ffffff;background:#0F3460;padding:4px 10px;display:inline-block;">${escapeHtml(todayFormatted.toUpperCase())}</td>
                  <td align="center" style="font-size:11px;color:#334155;font-weight:600;">${escapeHtml(baseUrl.replace(/^https?:\/\//, ''))}</td>
                  <td align="right" style="font-size:11px;color:#0F3460;font-weight:700;">${escapeHtml(campaign.editionLabel)}</td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Big Headline & Lead Quote -->
          <tr>
            <td style="padding:22px 24px 12px 24px;">
              <h1 style="margin:0 0 8px 0;font-family:Georgia,serif;font-size:24px;line-height:1.2;color:#0F3460;text-transform:uppercase;">${escapeHtml(campaign.mainTitle || campaign.subject)}</h1>
              ${campaign.introText ? `<p style="margin:0;font-family:Georgia,serif;font-style:italic;font-size:14px;line-height:1.55;color:#475569;border-bottom:1px solid #cbd5e1;padding-bottom:12px;">« ${escapeHtml(campaign.introText)} »</p>` : ''}
            </td>
          </tr>
          <!-- Two-Column Broadsheet Content -->
          <tr>
            <td style="padding:8px 24px 20px 24px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td valign="top" style="width:58%;padding-right:18px;border-right:1px solid #cbd5e1;">
                    ${heroAbs ? `<img src="${escapeHtml(heroAbs)}" alt="" width="320" style="display:block;width:100%;max-height:210px;object-fit:cover;margin-bottom:8px;" />` : ''}
                    <p style="margin:0 0 12px 0;font-size:12px;font-style:italic;color:#64748b;">${escapeHtml(campaign.greeting)}</p>
                    ${bodyParagraphs}
                  </td>
                  <td valign="top" style="width:42%;padding-left:16px;">
                    <p style="margin:0 0 12px 0;font-family:Georgia,serif;font-size:14px;font-weight:700;color:#0F3460;border-bottom:2px solid #D97706;padding-bottom:4px;">À LA UNE CETTE SEMAINE</p>
                    ${rightColumnHtml || '<p style="font-size:12px;color:#64748b;">Sélectionnez des publications de la semaine pour les afficher dans cette colonne.</p>'}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          ${extraArticlesHtml}
          <!-- CTA -->
          ${
            campaign.ctaLabel
              ? `<tr><td style="padding:4px 24px 24px 24px;text-align:center;">
                  <a href="${escapeHtml(ctaHref)}" style="display:inline-block;background:#0F3460;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:11px 24px;border-radius:4px;">${escapeHtml(campaign.ctaLabel)}</a>
                </td></tr>`
              : ''
          }
          <!-- Footer -->
          <tr>
            <td style="background:#071324;padding:20px 24px;color:#94a3b8;font-size:11px;line-height:1.6;">
              <p style="margin:0 0 4px 0;color:#e2e8f0;font-weight:600;">${escapeHtml(campaign.footerNote || settings.orgName)}</p>
              <p style="margin:0 0 6px 0;">${escapeHtml(settings.headquarters)} · ${escapeHtml(settings.email)}</p>
              <p style="margin:8px 0 0 0;"><a href="${escapeHtml(unsubUrl)}" style="color:#F5B82E;text-decoration:underline;">Se désinscrire de cette lettre d'information</a></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  // MODEL 2: MAGAZINE ALTERNÉ (inspiré du modèle visuel en blocs alternés photo/texte)
  if (style === 'magazine_alterne') {
    const alternatingRowsHtml = featured
      .map((art, idx) => {
        const artUrl = `${baseUrl}/publications/${encodeURIComponent(art.slug)}`;
        const thumb = resolvePublicAssetUrl(art.coverImageUrl, baseUrl);
        const catLabel = `#${categoryNameFor(art.categoryId).replace(/\s+/g, '')}`;
        const photoCell = `<td valign="top" style="width:48%;padding:0;">
          ${thumb ? `<img src="${escapeHtml(thumb)}" alt="${escapeHtml(art.title)}" width="275" style="display:block;width:100%;height:190px;object-fit:cover;" />` : `<div style="height:190px;background:#e2e8f0;"></div>`}
        </td>`;
        const textCell = `<td valign="middle" style="width:52%;padding:18px 20px;background:#ffffff;">
          <p style="margin:0 0 6px 0;font-size:12px;font-weight:700;color:${idx % 2 === 0 ? '#D97706' : '#1B6B4A'};">${escapeHtml(catLabel)}</p>
          <p style="margin:0 0 8px 0;font-size:17px;font-weight:700;color:#0F3460;line-height:1.3;">${escapeHtml(art.title)}</p>
          <p style="margin:0 0 14px 0;font-size:13px;color:#475569;line-height:1.5;">${escapeHtml((art.excerpt || art.content).slice(0, 115))}...</p>
          <a href="${escapeHtml(artUrl)}" style="display:inline-block;background:#1B6B4A;color:#ffffff;font-size:12px;font-weight:700;text-decoration:none;padding:9px 16px;border-radius:4px;">Lire l'article</a>
          <p style="margin:10px 0 0 0;"><a href="${escapeHtml(artUrl)}" style="font-size:11px;color:#0F3460;text-decoration:none;">&gt; Consulter le dossier complet</a></p>
        </td>`;

        return `<tr>
          <td style="padding:10px 0;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;background:#ffffff;">
              <tr>
                ${idx % 2 === 0 ? `${photoCell}${textCell}` : `${textCell}${photoCell}`}
              </tr>
            </table>
          </td>
        </tr>`;
      })
      .join('');

    return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(campaign.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:Inter,Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(campaign.preheader || campaign.subject)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:20px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;">
          <!-- Clean Top Bar -->
          <tr>
            <td style="padding:14px 20px;border-bottom:1px solid #e2e8f0;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    ${logoAbs ? `<img src="${escapeHtml(logoAbs)}" alt="${escapeHtml(settings.acronym)}" height="32" style="display:inline-block;vertical-align:middle;" />` : `<strong style="color:#0F3460;">${escapeHtml(settings.acronym)}</strong>`}
                  </td>
                  <td align="right" style="font-size:11px;color:#0F3460;font-weight:600;">
                    <a href="${escapeHtml(baseUrl)}/domaines" style="color:#0F3460;text-decoration:none;">Domaines</a> &nbsp;|&nbsp;
                    <a href="${escapeHtml(baseUrl)}/projets" style="color:#0F3460;text-decoration:none;">Projets</a> &nbsp;|&nbsp;
                    <a href="${escapeHtml(baseUrl)}/publications" style="color:#0F3460;text-decoration:none;">Actualités</a> &nbsp;|&nbsp;
                    <a href="${escapeHtml(baseUrl)}/faire-un-don" style="color:#1B6B4A;text-decoration:none;font-weight:700;">Soutenir</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Branded Edition Header -->
          <tr>
            <td style="padding:20px 24px 16px 24px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <p style="margin:0;font-size:26px;font-weight:800;letter-spacing:0.03em;color:#0F3460;">${escapeHtml(settings.acronym)} <span style="color:#1B6B4A;">&amp;</span> VOUS</p>
                    <p style="margin:3px 0 0 0;font-size:12px;color:#64748b;border-top:2px solid #1B6B4A;display:inline-block;padding-top:3px;">${escapeHtml(campaign.editionLabel)}</p>
                  </td>
                  <td align="right" valign="middle">
                    <p style="margin:0;font-size:11px;color:#475569;font-weight:600;">Édition du</p>
                    <p style="margin:2px 0 0 0;font-size:12px;color:#1B6B4A;font-weight:700;">${escapeHtml(todayFormatted)}</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Full-Width Hero & Primary Action -->
          ${heroAbs ? `<tr><td><img src="${escapeHtml(heroAbs)}" alt="" width="600" style="display:block;width:100%;max-height:270px;object-fit:cover;" /></td></tr>` : ''}
          <tr>
            <td style="padding:20px 24px 16px 24px;">
              <h1 style="margin:0 0 10px 0;font-size:21px;line-height:1.3;color:#0F3460;">${escapeHtml(campaign.mainTitle || campaign.subject)}</h1>
              <p style="margin:0 0 10px 0;font-size:13px;font-weight:600;color:#1B6B4A;">${escapeHtml(campaign.greeting)}</p>
              ${campaign.introText ? `<p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(campaign.introText)}</p>` : ''}
              ${bodyParagraphs}
              ${
                campaign.ctaLabel
                  ? `<div style="margin:14px 0 4px 0;">
                      <a href="${escapeHtml(ctaHref)}" style="display:inline-block;background:#0F3460;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:11px 22px;border-radius:4px;">${escapeHtml(campaign.ctaLabel)}</a>
                    </div>`
                  : ''
              }
            </td>
          </tr>
          <!-- Alternating Activity Cards -->
          <tr>
            <td style="padding:4px 16px 18px 16px;background:#f8fafc;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                ${alternatingRowsHtml}
              </table>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background:#071324;padding:22px 24px;color:#94a3b8;font-size:12px;line-height:1.6;">
              <p style="margin:0 0 6px 0;color:#e2e8f0;font-weight:600;">${escapeHtml(campaign.footerNote || settings.orgName)}</p>
              <p style="margin:0 0 6px 0;">${escapeHtml(settings.headquarters)} · ${escapeHtml(settings.email)}</p>
              <p style="margin:10px 0 0 0;"><a href="${escapeHtml(unsubUrl)}" style="color:#F5B82E;text-decoration:underline;">Se désinscrire de cette lettre d'information</a></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  // MODEL 3: CLASSIQUE OSEF-RDC
  const featuredHtml = featured.length
    ? `
      <div style="margin:24px 0;padding-top:20px;border-top:1px solid #e2e8f0;">
        <p style="margin:0 0 14px 0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#1B6B4A;">À lire sur notre plateforme</p>
        ${featured
          .map((art) => {
            const artUrl = `${baseUrl}/publications/${encodeURIComponent(art.slug)}`;
            return `
            <div style="margin-bottom:14px;padding:14px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;">
              <p style="margin:0 0 4px 0;font-size:11px;color:#64748b;">${escapeHtml(art.publishedAt)}</p>
              <a href="${escapeHtml(artUrl)}" style="display:block;font-size:16px;font-weight:700;color:#0F3460;text-decoration:none;margin-bottom:6px;">${escapeHtml(art.title)}</a>
              <p style="margin:0;font-size:13px;color:#475569;line-height:1.5;">${escapeHtml(art.excerpt || '')}</p>
            </div>`;
          })
          .join('')}
      </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(campaign.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:Inter,Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(campaign.preheader || campaign.subject)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:#0A192F;padding:24px 28px;color:#ffffff;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    ${logoAbs ? `<img src="${escapeHtml(logoAbs)}" alt="${escapeHtml(settings.acronym)}" height="42" style="display:inline-block;vertical-align:middle;border-radius:6px;margin-right:10px;" />` : ''}
                    <span style="font-size:18px;font-weight:700;letter-spacing:0.04em;vertical-align:middle;color:#ffffff;">${escapeHtml(settings.acronym)}</span>
                  </td>
                  <td align="right" style="font-size:12px;color:#F5B82E;font-weight:600;">
                    ${escapeHtml(campaign.editionLabel)}
                  </td>
                </tr>
              </table>
              <p style="margin:12px 0 0 0;font-size:12px;color:#cbd5e1;">${escapeHtml(settings.orgName)} — ${escapeHtml(settings.slogan)}</p>
            </td>
          </tr>
          ${heroAbs ? `<tr><td><img src="${escapeHtml(heroAbs)}" alt="" width="600" style="display:block;width:100%;max-height:280px;object-fit:cover;" /></td></tr>` : ''}
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 12px 0;font-size:15px;font-weight:600;color:#0F3460;">${escapeHtml(campaign.greeting)}</p>
              ${campaign.introText ? `<p style="margin:0 0 18px 0;font-size:15px;line-height:1.65;color:#334155;">${escapeHtml(campaign.introText)}</p>` : ''}
              ${campaign.mainTitle ? `<h2 style="margin:0 0 12px 0;font-size:21px;line-height:1.3;color:#0F3460;">${escapeHtml(campaign.mainTitle)}</h2>` : ''}
              ${bodyParagraphs}
              ${featuredHtml}
              ${
                campaign.ctaLabel
                  ? `<div style="margin:26px 0 10px 0;text-align:center;">
                      <a href="${escapeHtml(ctaHref)}" style="display:inline-block;background:#F5B82E;color:#081526;font-size:14px;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:8px;">${escapeHtml(campaign.ctaLabel)}</a>
                    </div>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="background:#071324;padding:22px 28px;color:#94a3b8;font-size:12px;line-height:1.6;">
              <p style="margin:0 0 6px 0;color:#e2e8f0;font-weight:600;">${escapeHtml(campaign.footerNote || settings.orgName)}</p>
              <p style="margin:0 0 6px 0;">${escapeHtml(settings.headquarters)} · ${escapeHtml(settings.email)}</p>
              <p style="margin:10px 0 0 0;"><a href="${escapeHtml(unsubUrl)}" style="color:#F5B82E;text-decoration:underline;">Se désinscrire de cette lettre d'information</a></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendEmailWithEffectiveConfig(
  eff: ServerIntegrations,
  toEmail: string,
  subject: string,
  html: string,
  fromName: string,
): Promise<{ ok: boolean; error?: string }> {
  const fromAddress = eff.smtpFrom || eff.smtpUser || 'no-reply@osef-rdc.org';
  if (eff.smtpHost && eff.smtpUser && eff.smtpPass) {
    const transporter = nodemailer.createTransport({
      host: eff.smtpHost,
      port: eff.smtpPort || 587,
      secure: Boolean(eff.smtpSecure) || eff.smtpPort === 465,
      auth: {
        user: eff.smtpUser,
        pass: eff.smtpPass,
      },
    });
    await transporter.sendMail({
      from: `${fromName} <${fromAddress}>`,
      to: toEmail,
      subject,
      html,
    });
    return { ok: true };
  }

  if (eff.resendApiKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${eff.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${fromName} <${fromAddress}>`,
        to: [toEmail],
        subject,
        html,
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, error: `Resend API (${res.status}): ${txt.slice(0, 120)}` };
    }
    return { ok: true };
  }

  return {
    ok: false,
    error: "Aucun service d'envoi email (SMTP ou Resend) configuré côté serveur.",
  };
}

async function verifySocialAccountConnection(
  acc: StoredOrganizationSocialAccount,
): Promise<{ ok: boolean; detail: string; verifiedName?: string }> {
  if (acc.platform === 'webhook') {
    if (!isSafeExternalWebhookUrl(acc.externalId)) {
      return { ok: false, detail: 'URL Webhook HTTPS publique requise.' };
    }
    return { ok: true, detail: 'Endpoint Webhook HTTPS valide prêt pour diffusion.' };
  }

  if (acc.platform === 'facebook') {
    if (!acc.externalId || !acc.accessToken) {
      return { ok: false, detail: 'ID de Page et Jeton Facebook requis.' };
    }
    try {
      const res = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(acc.externalId)}?fields=id,name&access_token=${encodeURIComponent(acc.accessToken)}`,
      );
      const data = (await res.json().catch(() => ({}))) as {
        id?: string;
        name?: string;
        error?: { message?: string };
      };
      if (res.ok && data.id) {
        return {
          ok: true,
          verifiedName: data.name,
          detail: `Connexion vérifiée à la Page Facebook « ${data.name || data.id} ».`,
        };
      }
      return {
        ok: false,
        detail: data.error?.message || `Facebook API (${res.status}) : jeton ou Page ID refusé.`,
      };
    } catch {
      return { ok: false, detail: 'Impossible de joindre Facebook Graph API.' };
    }
  }

  if (acc.platform === 'instagram') {
    if (!acc.externalId || !acc.accessToken) {
      return { ok: false, detail: 'ID Instagram Business et Jeton Graph API requis.' };
    }
    try {
      const res = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(acc.externalId)}?fields=id,username&access_token=${encodeURIComponent(acc.accessToken)}`,
      );
      const data = (await res.json().catch(() => ({}))) as {
        id?: string;
        username?: string;
        error?: { message?: string };
      };
      if (res.ok && data.id) {
        return {
          ok: true,
          verifiedName: data.username ? `@${data.username}` : undefined,
          detail: `Compte Instagram Business vérifié (${data.username ? `@${data.username}` : data.id}).`,
        };
      }
      return {
        ok: false,
        detail: data.error?.message || `Instagram Graph API (${res.status}) : accès refusé.`,
      };
    } catch {
      return { ok: false, detail: 'Impossible de joindre Instagram Graph API.' };
    }
  }

  if (acc.platform === 'linkedin') {
    if (!acc.externalId || !acc.accessToken) {
      return { ok: false, detail: 'URN Organisation et Jeton LinkedIn requis.' };
    }
    try {
      const orgId = acc.externalId.replace(/^urn:li:organization:/, '');
      const res = await fetch(
        `https://api.linkedin.com/v2/organizations/${encodeURIComponent(orgId)}`,
        {
          headers: {
            Authorization: `Bearer ${acc.accessToken}`,
            'X-Restli-Protocol-Version': '2.0.0',
          },
        },
      );
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as { localizedName?: string };
        return {
          ok: true,
          verifiedName: data.localizedName,
          detail: `Page LinkedIn vérifiée (${data.localizedName || acc.externalId}).`,
        };
      }
      // Fallback check /v2/userinfo or /v2/me if r_organization_admin isn't on token
      const meRes = await fetch('https://api.linkedin.com/v2/userinfo', {
        headers: { Authorization: `Bearer ${acc.accessToken}` },
      });
      if (meRes.ok) {
        return {
          ok: true,
          detail: `Jeton LinkedIn actif pour ${acc.externalId} (permission organisation requise pour publier).`,
        };
      }
      return {
        ok: false,
        detail: `LinkedIn API (${res.status}) : vérifiez le jeton et l'URN organisation.`,
      };
    } catch {
      return { ok: false, detail: 'Impossible de joindre LinkedIn API.' };
    }
  }

  if (acc.platform === 'twitter') {
    const meUrl = 'https://api.twitter.com/2/users/me';
    try {
      const headers: Record<string, string> = {};
      if (acc.apiKey && acc.apiSecret && acc.accessToken && acc.accessTokenSecret) {
        headers['Authorization'] = buildTwitterOAuth1Header(
          'GET',
          meUrl,
          acc.apiKey,
          acc.apiSecret,
          acc.accessToken,
          acc.accessTokenSecret,
        );
      } else if (acc.accessToken) {
        headers['Authorization'] = `Bearer ${acc.accessToken}`;
      } else {
        return { ok: false, detail: 'Jeton X (Twitter) requis.' };
      }
      const res = await fetch(meUrl, { headers });
      const data = (await res.json().catch(() => ({}))) as {
        data?: { id?: string; username?: string; name?: string };
        detail?: string;
        title?: string;
      };
      if (res.ok && data.data?.id) {
        return {
          ok: true,
          verifiedName: data.data.username ? `@${data.data.username}` : data.data.name,
          detail: `Compte X vérifié (@${data.data.username || data.data.id}).`,
        };
      }
      return {
        ok: false,
        detail: data.detail || data.title || `X API (${res.status}) : jeton invalide ou droits insuffisants.`,
      };
    } catch {
      return { ok: false, detail: 'Impossible de joindre X API v2.' };
    }
  }

  return { ok: false, detail: 'Plateforme non supportée.' };
}

async function dispatchToSingleSocialAccount(
  acc: StoredOrganizationSocialAccount,
  article: ArticleItem,
  baseUrl: string,
  textBody: string,
): Promise<{ ok: boolean; detail: string; postUrl?: string; externalPostId?: string }> {
  const articleUrl = `${baseUrl}/publications/${article.slug}`;
  const coverAbsUrl = resolvePublicAssetUrl(article.coverImageUrl, baseUrl);

  if (acc.platform === 'facebook') {
    if (!acc.externalId || !acc.accessToken) {
      return { ok: false, detail: 'Identifiants Facebook incomplets.' };
    }
    try {
      const fbRes = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(acc.externalId)}/feed`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: textBody,
            link: articleUrl,
            access_token: acc.accessToken,
          }),
        },
      );
      const fbJson = (await fbRes.json().catch(() => ({}))) as {
        id?: string;
        error?: { message?: string };
      };
      if (fbRes.ok && fbJson.id) {
        const postUrl = fbJson.id.includes('_')
          ? `https://www.facebook.com/${fbJson.id.replace('_', '/posts/')}`
          : `https://www.facebook.com/${fbJson.id}`;
        return {
          ok: true,
          externalPostId: fbJson.id,
          postUrl,
          detail: `Publié sur la Page Facebook « ${acc.accountName} ».`,
        };
      }
      return {
        ok: false,
        detail: fbJson.error?.message || `Erreur Facebook (${fbRes.status}). Vérifiez les droits de la Page.`,
      };
    } catch {
      return { ok: false, detail: 'Échec de connexion à Facebook Graph API.' };
    }
  }

  if (acc.platform === 'instagram') {
    if (!acc.externalId || !acc.accessToken) {
      return { ok: false, detail: 'Identifiants Instagram incomplets.' };
    }
    if (!coverAbsUrl || !coverAbsUrl.startsWith('https://') || coverAbsUrl.includes('localhost')) {
      return {
        ok: false,
        detail:
          'Instagram exige une image de couverture publique accessible en HTTPS (publiez d’abord sur le domaine public HTTPS).',
      };
    }
    try {
      const createRes = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(acc.externalId)}/media`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            image_url: coverAbsUrl,
            caption: `${textBody}\n\n${articleUrl}`,
            access_token: acc.accessToken,
          }),
        },
      );
      const createJson = (await createRes.json().catch(() => ({}))) as {
        id?: string;
        error?: { message?: string };
      };
      if (!createRes.ok || !createJson.id) {
        return {
          ok: false,
          detail: createJson.error?.message || `Erreur préparation média Instagram (${createRes.status}).`,
        };
      }
      const pubRes = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(acc.externalId)}/media_publish`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            creation_id: createJson.id,
            access_token: acc.accessToken,
          }),
        },
      );
      const pubJson = (await pubRes.json().catch(() => ({}))) as {
        id?: string;
        error?: { message?: string };
      };
      if (!pubRes.ok || !pubJson.id) {
        return {
          ok: false,
          detail: pubJson.error?.message || `Erreur publication Instagram (${pubRes.status}).`,
        };
      }
      let postUrl: string | undefined;
      const permRes = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(pubJson.id)}?fields=permalink&access_token=${encodeURIComponent(acc.accessToken)}`,
      ).catch(() => null);
      if (permRes?.ok) {
        const permData = (await permRes.json().catch(() => ({}))) as { permalink?: string };
        postUrl = permData.permalink;
      }
      return {
        ok: true,
        externalPostId: pubJson.id,
        postUrl,
        detail: `Publié sur Instagram « ${acc.accountName} ».`,
      };
    } catch {
      return { ok: false, detail: 'Échec de connexion à Instagram Graph API.' };
    }
  }

  if (acc.platform === 'linkedin') {
    if (!acc.externalId || !acc.accessToken) {
      return { ok: false, detail: 'Identifiants LinkedIn incomplets.' };
    }
    try {
      const liRes = await fetch('https://api.linkedin.com/v2/ugcPosts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${acc.accessToken}`,
          'Content-Type': 'application/json',
          'X-Restli-Protocol-Version': '2.0.0',
        },
        body: JSON.stringify({
          author: acc.externalId,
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
      const liText = await liRes.text().catch(() => '');
      if (liRes.ok) {
        let parsedId = liRes.headers.get('x-restli-id') || '';
        try {
          const parsed = JSON.parse(liText) as { id?: string };
          if (parsed.id) parsedId = parsed.id;
        } catch {
          // Header id already handled
        }
        const postUrl = parsedId
          ? `https://www.linkedin.com/feed/update/${encodeURIComponent(parsedId)}`
          : undefined;
        return {
          ok: true,
          externalPostId: parsedId || undefined,
          postUrl,
          detail: `Publié sur la Page LinkedIn « ${acc.accountName} ».`,
        };
      }
      return {
        ok: false,
        detail: `Erreur LinkedIn (${liRes.status}) : ${liText.slice(0, 140) || "vérifiez l'URN et le jeton."}`,
      };
    } catch {
      return { ok: false, detail: 'Échec de connexion à LinkedIn API.' };
    }
  }

  if (acc.platform === 'twitter') {
    const tweetUrl = 'https://api.twitter.com/2/tweets';
    const maxCopyLen = Math.max(40, 275 - articleUrl.length - 2);
    const trimmedCopy =
      textBody.length > maxCopyLen ? `${textBody.slice(0, maxCopyLen - 1)}…` : textBody;
    const tweetText = trimmedCopy.includes(articleUrl)
      ? trimmedCopy
      : `${trimmedCopy}\n${articleUrl}`;

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (acc.apiKey && acc.apiSecret && acc.accessToken && acc.accessTokenSecret) {
        headers['Authorization'] = buildTwitterOAuth1Header(
          'POST',
          tweetUrl,
          acc.apiKey,
          acc.apiSecret,
          acc.accessToken,
          acc.accessTokenSecret,
        );
      } else if (acc.accessToken) {
        headers['Authorization'] = `Bearer ${acc.accessToken}`;
      } else {
        return { ok: false, detail: 'Jeton X manquant.' };
      }

      const xRes = await fetch(tweetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ text: tweetText }),
      });
      const xJson = (await xRes.json().catch(() => ({}))) as {
        data?: { id?: string };
        detail?: string;
        title?: string;
      };
      if (xRes.ok && xJson.data?.id) {
        return {
          ok: true,
          externalPostId: xJson.data.id,
          postUrl: `https://x.com/i/web/status/${xJson.data.id}`,
          detail: `Publié sur le compte X « ${acc.accountName} ».`,
        };
      }
      return {
        ok: false,
        detail: xJson.detail || xJson.title || `Erreur X API (${xRes.status}).`,
      };
    } catch {
      return { ok: false, detail: 'Échec de connexion à X API v2.' };
    }
  }

  if (acc.platform === 'webhook') {
    if (!isSafeExternalWebhookUrl(acc.externalId)) {
      return { ok: false, detail: 'URL Webhook HTTPS invalide ou non publique.' };
    }
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (acc.webhookSecret) headers['X-Webhook-Secret'] = acc.webhookSecret;
      const whRes = await fetch(acc.externalId, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          event: 'osef.article.published',
          accountId: acc.id,
          accountName: acc.accountName,
          message: textBody,
          article: {
            id: article.id,
            title: article.title,
            slug: article.slug,
            excerpt: article.excerpt,
            url: articleUrl,
            coverImageUrl: coverAbsUrl || undefined,
            publishedAt: article.publishedAt,
          },
        }),
      });
      if (whRes.ok) {
        const whJson = (await whRes.json().catch(() => ({}))) as {
          postUrl?: string;
          id?: string;
        };
        return {
          ok: true,
          externalPostId: whJson.id,
          postUrl: whJson.postUrl && isSafeUrl(whJson.postUrl) ? whJson.postUrl : undefined,
          detail: `Transmis via « ${acc.accountName} ».`,
        };
      }
      return { ok: false, detail: `Erreur webhook (${whRes.status}).` };
    } catch {
      return { ok: false, detail: 'Échec de transmission au webhook.' };
    }
  }

  return { ok: false, detail: 'Plateforme non reconnue.' };
}

async function dispatchArticleToAccounts(
  accounts: StoredOrganizationSocialAccount[],
  article: ArticleItem,
  baseUrl: string,
  customMessage?: string,
): Promise<
  Array<{
    account: StoredOrganizationSocialAccount;
    ok: boolean;
    detail: string;
    postUrl?: string;
    externalPostId?: string;
  }>
> {
  const articleUrl = `${baseUrl}/publications/${article.slug}`;
  const textBody =
    customMessage?.trim() ||
    `${article.title}\n\n${article.excerpt || article.content.slice(0, 200)}\n\nLire sur le site OSEF-RDC : ${articleUrl}`;
  const results: Array<{
    account: StoredOrganizationSocialAccount;
    ok: boolean;
    detail: string;
    postUrl?: string;
    externalPostId?: string;
  }> = [];

  for (const acc of accounts) {
    const lockKey = `${article.id}:${acc.id}`;
    if (inFlightSocialDispatches.has(lockKey)) {
      results.push({
        account: acc,
        ok: false,
        detail: 'Diffusion déjà en cours sur ce compte (protection anti-doublon).',
      });
      continue;
    }
    inFlightSocialDispatches.add(lockKey);
    try {
      const res = await dispatchToSingleSocialAccount(acc, article, baseUrl, textBody);
      results.push({ account: acc, ...res });
    } finally {
      inFlightSocialDispatches.delete(lockKey);
    }
  }

  return results;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '8mb' }));

  // Serve uploaded media/documents with persistent DB-backed fallback if container disk resets
  app.get('/uploads/:fileName', async (req, res, next) => {
    const safeName = path.basename(String(req.params['fileName'] ?? ''));
    if (!safeName || !/^[a-zA-Z0-9._-]+$/.test(safeName)) {
      next();
      return;
    }
    const resolvedPath = path.resolve(UPLOADS_DIR, safeName);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).end();
      return;
    }
    if (fs.existsSync(resolvedPath)) {
      next();
      return;
    }
    try {
      const state = await getFullState();
      const stored = (state.uploadedFiles || []).find((f) => f.fileName === safeName);
      if (!stored || !stored.base64) {
        next();
        return;
      }
      const buffer = Buffer.from(stored.base64, 'base64');
      try {
        if (!fs.existsSync(UPLOADS_DIR)) {
          fs.mkdirSync(UPLOADS_DIR, { recursive: true });
        }
        fs.writeFileSync(resolvedPath, buffer);
      } catch {
        // non-blocking cache restore
      }
      res.setHeader('Content-Type', stored.mimeType || 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000');
      res.send(buffer);
    } catch {
      next();
    }
  });

  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      dotfiles: 'deny',
      index: false,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=31536000');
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

  app.post('/api/public/articles/:slug/view', async (req, res) => {
    const slug = String(req.params.slug ?? '').trim();
    if (!slug) {
      res.status(400).json({ error: 'Slug manquant.' });
      return;
    }
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`article-view:${clientIp}:${slug}`, 6, 60_000)) {
      res.json({ ok: true, throttled: true });
      return;
    }
    try {
      let viewsCount = 0;
      await commitState((state) => {
        const art = state.articles.find((a) => a.slug === slug && a.published);
        if (art) {
          art.viewsCount = (art.viewsCount || 0) + 1;
          viewsCount = art.viewsCount;
        }
      });
      res.json({ ok: true, viewsCount });
    } catch {
      res.status(500).json({ error: 'Impossible d’enregistrer la visite.' });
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
      let persistentToken = '';
      const updated = await commitState((s) => {
        if (s.users.length > 0) return;
        const createdUser = {
          id: newUserId,
          fullName,
          email,
          role: 'super_admin' as UserRole,
          active: true,
          approvalStatus: 'active' as const,
          sessionVersion: 1,
          passwordHash: hashPassword(password),
          createdAt: now,
          lastLoginAt: now,
        };
        s.users.push(createdUser);
        persistentToken = createPersistentAdminSession(s, createdUser);
        appendActivity(s, email, 'Initialisation Super Administrateur', 'utilisateur', fullName);
      });

      const created = updated.users.find((u) => u.id === newUserId);
      if (!created || !persistentToken) {
        res.status(409).json({ error: 'Compte déjà initialisé.' });
        return;
      }

      setAdminSessionCookie(res, persistentToken);
      res.status(201).json({
        token: persistentToken,
        user: sanitizeUser(created, updated.adminSessions),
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
                : 'Ce compte est désactivé par le Super Administrateur.';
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

        let persistentToken = '';
        const updated = await commitState((s) => {
          const target = s.users.find((u) => u.id === user.id);
          if (target) {
            target.lastLoginAt = new Date().toISOString();
            persistentToken = createPersistentAdminSession(s, target);
          }
        });
        const refreshedUser = updated.users.find((u) => u.id === user.id) || user;

        setAdminSessionCookie(res, persistentToken);
        res.json({
          token: persistentToken,
          user: sanitizeUser(refreshedUser, updated.adminSessions),
        });
        return;
      }

      // If ADMIN_PASSCODE is configured and no user matched yet
      if (
        envPasscode.length > 0 &&
        password.length === envPasscode.length &&
        crypto.timingSafeEqual(Buffer.from(password), Buffer.from(envPasscode))
      ) {
        const fallbackEmail = email || state.settings.email;
        const envUser = {
          id: 'env-super-admin',
          fullName: 'Direction Exécutive OSEF-RDC',
          email: fallbackEmail,
          role: 'super_admin' as UserRole,
          active: true,
          approvalStatus: 'active' as const,
          passwordHash: '',
          sessionVersion: 1,
          createdAt: new Date().toISOString(),
        };
        let persistentToken = '';
        await commitState((s) => {
          persistentToken = createPersistentAdminSession(s, envUser);
        });
        if (!persistentToken) {
          persistentToken = createSessionToken({
            sub: 'env-super-admin',
            email: fallbackEmail,
            fullName: 'Direction Exécutive OSEF-RDC',
            role: 'super_admin',
          });
        }
        setAdminSessionCookie(res, persistentToken);
        res.json({
          token: persistentToken,
          user: {
            id: 'env-super-admin',
            fullName: 'Direction Exécutive OSEF-RDC',
            email: fallbackEmail,
            role: 'super_admin',
            active: true,
            createdAt: envUser.createdAt,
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
      let persistentToken = '';
      const updated = await commitState((s) => {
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
          user.sessionVersion = user.sessionVersion ?? 1;
          user.inviteTokenHash = undefined;
          user.inviteTokenExpiresAt = undefined;
          user.lastLoginAt = new Date().toISOString();
          persistentToken = createPersistentAdminSession(s, user);
          appendActivity(s, user.email, "Activation via lien d'invitation", 'utilisateur', user.fullName);
          activatedUser = sanitizeUser(user, s.adminSessions);
        }
      });

      if (!activatedUser || !persistentToken) {
        res.status(400).json({
          error: "Lien d'invitation invalide ou expiré. Demandez un nouveau lien au Super Administrateur.",
        });
        return;
      }

      const freshUser = updated.users.find((u) => u.id === activatedUser!.id);
      setAdminSessionCookie(res, persistentToken);
      res.json({
        token: persistentToken,
        user: freshUser ? sanitizeUser(freshUser, updated.adminSessions) : activatedUser,
      });
    } catch (error) {
      console.error('Accept invite error:', error);
      res.status(500).json({ error: "Erreur lors de l'activation du compte." });
    }
  });

  app.post('/api/admin/logout', async (req, res) => {
    const { token } = extractRequestAuthToken(req);
    clearAdminSessionCookie(res);
    if (token) {
      const tokenHash = hashSessionToken(token);
      await commitState((s) => {
        if (Array.isArray(s.adminSessions)) {
          s.adminSessions = s.adminSessions.filter((sess) => sess.tokenHash !== tokenHash);
        }
      }).catch(() => {});
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const state = await getFullState();
      if (req.adminUser!.sub === 'env-super-admin') {
        res.json({
          authenticated: true,
          user: {
            id: 'env-super-admin',
            fullName: req.adminUser!.fullName,
            email: req.adminUser!.email,
            role: 'super_admin',
            active: true,
            createdAt: new Date().toISOString(),
          },
        });
        return;
      }
      const dbUser = state.users.find((u) => u.id === req.adminUser!.sub);
      if (!dbUser) {
        res.status(401).json({ error: 'Compte introuvable.' });
        return;
      }
      res.json({
        authenticated: true,
        user: sanitizeUser(dbUser, state.adminSessions),
      });
    } catch {
      res.status(500).json({ error: 'Impossible de vérifier la session.' });
    }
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
      const perms = getUserEffectivePermissions(state, req.adminUser!);
      const canSeeMessages = ['super_admin', 'admin', 'comm_manager'].includes(req.adminUser!.role);

      const allAccounts = getEffectiveOrganizationSocialAccounts(state);
      const visibleAccounts =
        perms.canConnectAccounts || perms.canManagePermissions
          ? allAccounts
          : filterAccountsForPermissions(allAccounts, perms);

      const allHistory = state.socialDispatchHistory || [];
      const visibleHistory = perms.canViewAllHistory
        ? allHistory
        : allHistory.filter(
            (h) => h.dispatchedById === req.adminUser!.sub || h.dispatchedByEmail === req.adminUser!.email,
          );

      const allRequests = state.socialPublishRequests || [];
      const visibleRequests = perms.canPublishDirect
        ? allRequests
        : allRequests.filter(
            (r) => r.requestedById === req.adminUser!.sub || r.requestedByEmail === req.adminUser!.email,
          );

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
        newsletterCampaigns: canSeeMessages ? state.newsletterCampaigns || [] : [],
        connectorStatus: getConnectorStatusSummary(state),
        currentUserPermissions: perms,
        socialAccounts: visibleAccounts.map(sanitizeSocialAccount),
        socialPublishRequests: visibleRequests,
        socialDispatchHistory: visibleHistory.slice(0, 120),
        users: isSuperAdmin ? state.users.map((u) => sanitizeUser(u, state.adminSessions)) : [],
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
        const mimeMap: Record<string, string> = {
          '.png': 'image/png',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.webp': 'image/webp',
          '.pdf': 'application/pdf',
        };
        await commitState((s) => {
          if (!Array.isArray(s.uploadedFiles)) {
            s.uploadedFiles = [];
          }
          s.uploadedFiles = [
            {
              fileName: finalName,
              mimeType: mimeMap[ext] || 'application/octet-stream',
              base64: buffer.toString('base64'),
              sizeBytes: buffer.length,
              uploadedAt: new Date().toISOString(),
            },
            ...s.uploadedFiles.filter((f) => f.fileName !== finalName),
          ];
        });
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

        // Include DB-backed uploaded images not yet restored to local disk
        for (const storedFile of state.uploadedFiles || []) {
          const ext = path.extname(storedFile.fileName).toLowerCase();
          if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) continue;
          const url = `/uploads/${storedFile.fileName}`;
          if (assets.some((a) => a.url === url)) continue;
          assets.push({
            id: `importe-${storedFile.fileName}`,
            fileName: storedFile.fileName,
            url,
            source: 'importe',
            sizeBytes: storedFile.sizeBytes,
            extension: ext.replace('.', '').toUpperCase(),
            usages: computeUsages(url),
          });
        }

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
      const state = await getFullState();
      const existsInDb = (state.uploadedFiles || []).some((f) => f.fileName === safeName);
      if (!fs.existsSync(targetPath) && !existsInDb) {
        res.status(404).json({ error: 'Fichier introuvable dans les médias importés.' });
        return;
      }
      try {
        if (fs.existsSync(targetPath)) {
          fs.unlinkSync(targetPath);
        }
        await commitState((s) => {
          if (Array.isArray(s.uploadedFiles)) {
            s.uploadedFiles = s.uploadedFiles.filter((f) => f.fileName !== safeName);
          }
          appendActivity(
            s,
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

      const donationRaw = (body['donationInfo'] as Record<string, unknown>) || {};
      const cleanField = (val: unknown, maxLen = 180) =>
        String(val ?? '').trim().slice(0, maxLen);

      const updated = await commitState((state) => {
        const prevDonation = state.settings.donationInfo;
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
          donationInfo: body['donationInfo']
            ? {
                introText: cleanField(donationRaw['introText'], 500),
                airtelMoneyNumber: cleanField(donationRaw['airtelMoneyNumber'], 80),
                airtelMoneyName: cleanField(donationRaw['airtelMoneyName'], 160),
                mpesaNumber: cleanField(donationRaw['mpesaNumber'], 80),
                mpesaName: cleanField(donationRaw['mpesaName'], 160),
                mobileMoneyProvider: cleanField(donationRaw['mobileMoneyProvider'], 120),
                mobileMoneyNumber: cleanField(donationRaw['mobileMoneyNumber'], 80),
                mobileMoneyName: cleanField(donationRaw['mobileMoneyName'], 160),
                bankName: cleanField(donationRaw['bankName'], 160),
                accountHolder: cleanField(donationRaw['accountHolder'], 180),
                accountNumber: cleanField(donationRaw['accountNumber'], 120),
                iban: cleanField(donationRaw['iban'], 120),
                swiftBic: cleanField(donationRaw['swiftBic'], 80),
                currency: cleanField(donationRaw['currency'], 80),
                branchAddress: cleanField(donationRaw['branchAddress'], 220),
                additionalNote: cleanField(donationRaw['additionalNote'], 500),
              }
            : prevDonation,
        };
        appendActivity(state, req.adminUser!.email, 'Mise à jour des paramètres', 'paramètres', state.settings.acronym);
      });
      res.json({ settings: updated.settings });
    },
  );

  // Server-side Social & Email Integrations config (never echoes secrets back to browser)
  app.get(
    '/api/admin/integrations',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager', 'editor']),
    async (_req, res) => {
      const state = await getFullState();
      res.json(getConnectorStatusSummary(state));
    },
  );

  app.put(
    '/api/admin/integrations',
    requireAuth,
    requireRole(['super_admin', 'admin']),
    async (req: AuthRequest, res) => {
      const body = req.body as Record<string, unknown>;
      const webhookUrl = String(body['socialWebhookUrl'] ?? '').trim();
      if (webhookUrl && !isSafeExternalWebhookUrl(webhookUrl)) {
        res.status(400).json({
          error: 'URL Webhook invalide : utilisez exclusivement une URL HTTPS publique externe.',
        });
        return;
      }

      const updated = await commitState((state) => {
        const prev = state.serverIntegrations || {};
        const next: ServerIntegrations = { ...prev };

        if (body['fbPageId'] !== undefined) next.fbPageId = String(body['fbPageId']).trim();
        if (body['clearFacebook'] === true) {
          next.fbPageId = '';
          next.fbPageAccessToken = '';
        } else if (String(body['fbPageAccessToken'] ?? '').trim()) {
          next.fbPageAccessToken = String(body['fbPageAccessToken']).trim();
        }

        if (body['linkedinOrgUrn'] !== undefined) {
          next.linkedinOrgUrn = String(body['linkedinOrgUrn']).trim();
        }
        if (body['clearLinkedin'] === true) {
          next.linkedinOrgUrn = '';
          next.linkedinAccessToken = '';
        } else if (String(body['linkedinAccessToken'] ?? '').trim()) {
          next.linkedinAccessToken = String(body['linkedinAccessToken']).trim();
        }

        if (body['clearWebhook'] === true) {
          next.socialWebhookUrl = '';
          next.socialWebhookSecret = '';
        } else {
          if (body['socialWebhookUrl'] !== undefined) next.socialWebhookUrl = webhookUrl;
          if (String(body['socialWebhookSecret'] ?? '').trim()) {
            next.socialWebhookSecret = String(body['socialWebhookSecret']).trim();
          }
        }

        if (body['clearEmail'] === true) {
          next.smtpHost = '';
          next.smtpUser = '';
          next.smtpPass = '';
          next.smtpFrom = '';
          next.resendApiKey = '';
        } else {
          if (body['smtpHost'] !== undefined) next.smtpHost = String(body['smtpHost']).trim();
          if (body['smtpPort'] !== undefined) {
            const port = Number(body['smtpPort']);
            next.smtpPort = Number.isFinite(port) && port > 0 ? port : 587;
          }
          if (typeof body['smtpSecure'] === 'boolean') next.smtpSecure = body['smtpSecure'];
          if (body['smtpUser'] !== undefined) next.smtpUser = String(body['smtpUser']).trim();
          if (String(body['smtpPass'] ?? '').trim()) {
            next.smtpPass = String(body['smtpPass']).trim();
          }
          if (body['smtpFrom'] !== undefined) next.smtpFrom = String(body['smtpFrom']).trim();
          if (String(body['resendApiKey'] ?? '').trim()) {
            next.resendApiKey = String(body['resendApiKey']).trim();
          }
        }

        state.serverIntegrations = next;

        // Keep centralized organization socialAccounts synchronized with Paramètres updates
        if (!state.socialAccounts) state.socialAccounts = [];
        const nowIso = new Date().toISOString();
        const upsertLegacyAccount = (
          id: string,
          platform: SocialPlatform,
          accountName: string,
          externalId: string | undefined,
          secret: string | undefined,
          clearFlag: boolean,
        ) => {
          if (clearFlag) {
            state.socialAccounts = state.socialAccounts!.filter((a) => a.id !== id);
            return;
          }
          if (!externalId) return;
          const existing = state.socialAccounts!.find((a) => a.id === id);
          if (existing) {
            existing.externalId = externalId;
            if (platform === 'webhook' && secret) existing.webhookSecret = secret;
            if (platform !== 'webhook' && secret) existing.accessToken = secret;
            existing.active = true;
          } else if (secret || platform === 'webhook') {
            state.socialAccounts!.unshift({
              id,
              platform,
              accountName,
              externalId,
              pageUrl:
                platform === 'facebook'
                  ? `https://www.facebook.com/${encodeURIComponent(externalId)}`
                  : undefined,
              active: true,
              connectedByUserId: req.adminUser!.sub,
              connectedByName: req.adminUser!.fullName,
              connectedByEmail: req.adminUser!.email,
              connectedAt: nowIso,
              ...(platform === 'webhook' ? { webhookSecret: secret } : { accessToken: secret }),
            });
          }
        };

        upsertLegacyAccount(
          'org-acc-fb-legacy',
          'facebook',
          `Page Facebook OSEF-RDC (${next.fbPageId || ''})`,
          next.fbPageId,
          next.fbPageAccessToken,
          body['clearFacebook'] === true,
        );
        upsertLegacyAccount(
          'org-acc-li-legacy',
          'linkedin',
          'Page LinkedIn OSEF-RDC',
          next.linkedinOrgUrn,
          next.linkedinAccessToken,
          body['clearLinkedin'] === true,
        );
        upsertLegacyAccount(
          'org-acc-wh-legacy',
          'webhook',
          'Webhook multi-réseaux OSEF-RDC',
          next.socialWebhookUrl,
          next.socialWebhookSecret,
          body['clearWebhook'] === true,
        );

        appendActivity(
          state,
          req.adminUser!.email,
          'Mise à jour connecteurs API / Email',
          'intégrations',
          'Réseaux sociaux & Newsletter',
        );
      });

      res.json({
        ok: true,
        connectorStatus: getConnectorStatusSummary(updated),
        socialAccounts: getEffectiveOrganizationSocialAccounts(updated).map(sanitizeSocialAccount),
      });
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

  // Articles / Publications CRUD (respects multi-admin publishing permissions)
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

      const preState = await getFullState();
      const perms = getUserEffectivePermissions(preState, req.adminUser!);
      const wantsPublished = body['published'] !== false;
      const canPublish = perms.canPublishDirect;
      const effectivePublished = canPublish ? wantsPublished : false;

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
        published: effectivePublished,
        reviewStatus: effectivePublished ? 'approved' : 'pending_review',
        publishedAt: String(body['publishedAt'] ?? now.slice(0, 10)),
        createdAt: now,
        updatedAt: now,
      };

      const autoPublishSocial = body['autoPublishSocial'] === true && effectivePublished && canPublish;

      let updated = await commitState((state) => {
        state.articles.unshift(article);
        appendActivity(
          state,
          req.adminUser!.email,
          effectivePublished ? 'Publication article' : 'Soumission article pour validation',
          'article',
          article.title,
        );
      });

      let socialResults: Array<{
        accountId: string;
        accountName: string;
        platform: SocialDispatchRecord['platform'];
        ok: boolean;
        detail: string;
        postUrl?: string;
      }> = [];

      if (autoPublishSocial) {
        const allActive = getEffectiveOrganizationSocialAccounts(updated).filter((a) => a.active);
        const allowedActive = filterAccountsForPermissions(allActive, perms);
        const requestedIds = Array.isArray(body['socialAccountIds'])
          ? (body['socialAccountIds'] as unknown[]).map((x) => String(x))
          : null;
        const targetAccounts = requestedIds
          ? allowedActive.filter((a) => requestedIds.includes(a.id))
          : allowedActive;

        if (targetAccounts.length > 0) {
          const dispatchOutcomes = await dispatchArticleToAccounts(
            targetAccounts,
            article,
            getBaseUrl(req),
          );
          socialResults = dispatchOutcomes.map((o) => ({
            accountId: o.account.id,
            accountName: o.account.accountName,
            platform: o.account.platform,
            ok: o.ok,
            detail: o.detail,
            postUrl: o.postUrl,
          }));
          const dispatchedAt = new Date().toISOString();
          const newRecords: SocialDispatchRecord[] = dispatchOutcomes.map((o) => ({
            id: crypto.randomUUID(),
            accountId: o.account.id,
            accountName: o.account.accountName,
            platform: o.account.platform,
            mode: 'auto_api' as const,
            status: o.ok ? 'succes' : 'echec',
            dispatchedAt,
            dispatchedById: req.adminUser!.sub,
            dispatchedByName: req.adminUser!.fullName,
            dispatchedByEmail: req.adminUser!.email,
            postUrl: o.postUrl,
            externalPostId: o.externalPostId,
            note: o.detail,
          }));

          updated = await commitState((state) => {
            const target = state.articles.find((a) => a.id === article.id);
            if (target) {
              target.socialDispatches = [...newRecords, ...(target.socialDispatches || [])];
            }
            state.socialDispatchHistory = [
              ...newRecords.map((r) => ({
                ...r,
                articleId: article.id,
                articleTitle: article.title,
                articleSlug: article.slug,
              })),
              ...(state.socialDispatchHistory || []),
            ].slice(0, 300);

            const okCount = dispatchOutcomes.filter((o) => o.ok).length;
            if (okCount > 0) {
              appendActivity(
                state,
                req.adminUser!.email,
                'Diffusion automatique réseaux sociaux',
                'article',
                `${article.title} (${dispatchOutcomes
                  .filter((o) => o.ok)
                  .map((s) => s.account.accountName)
                  .join(', ')})`,
              );
            }
          });
        }
      }

      res.status(201).json({
        article,
        articles: updated.articles,
        socialResults,
        requiresApproval: !canPublish,
      });
    },
  );

  // Centralized Organization Social Accounts & Multi-Admin Governance
  app.get(
    '/api/admin/social/connectors',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager', 'editor']),
    async (req: AuthRequest, res) => {
      const state = await getFullState();
      const perms = getUserEffectivePermissions(state, req.adminUser!);
      const allAccounts = getEffectiveOrganizationSocialAccounts(state);
      const visibleAccounts =
        perms.canConnectAccounts || perms.canManagePermissions
          ? allAccounts
          : filterAccountsForPermissions(allAccounts, perms);

      res.json({
        ...getConnectorStatusSummary(state),
        permissions: perms,
        accounts: visibleAccounts.map(sanitizeSocialAccount),
      });
    },
  );

  app.post(
    '/api/admin/social/accounts',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager', 'editor']),
    async (req: AuthRequest, res) => {
      const state = await getFullState();
      const perms = getUserEffectivePermissions(state, req.adminUser!);
      if (!perms.canConnectAccounts) {
        res.status(403).json({
          error:
            "Seul le Super Administrateur (ou un administrateur autorisé) peut connecter des comptes sociaux de l'organisation.",
        });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const platform = String(body['platform'] ?? '') as SocialPlatform;
      const allowedPlatforms: SocialPlatform[] = [
        'facebook',
        'instagram',
        'linkedin',
        'twitter',
        'webhook',
      ];
      if (!allowedPlatforms.includes(platform)) {
        res.status(400).json({ error: 'Réseau social non supporté.' });
        return;
      }

      const accountName = String(body['accountName'] ?? '').trim().slice(0, 140);
      const externalId = String(body['externalId'] ?? '').trim().slice(0, 400);
      const pageUrl = String(body['pageUrl'] ?? '').trim().slice(0, 400);
      const accessToken = String(body['accessToken'] ?? '').trim();
      const apiKey = String(body['apiKey'] ?? '').trim();
      const apiSecret = String(body['apiSecret'] ?? '').trim();
      const accessTokenSecret = String(body['accessTokenSecret'] ?? '').trim();
      const webhookSecret = String(body['webhookSecret'] ?? '').trim();

      if (!accountName || !externalId) {
        res.status(400).json({ error: 'Nom officiel du compte / Page et identifiant requis.' });
        return;
      }
      if (pageUrl && !isSafeUrl(pageUrl)) {
        res.status(400).json({ error: 'URL publique du compte invalide.' });
        return;
      }
      if (platform === 'webhook' && !isSafeExternalWebhookUrl(externalId)) {
        res.status(400).json({ error: 'URL Webhook invalide (HTTPS public requis).' });
        return;
      }
      if (platform !== 'webhook' && !accessToken) {
        res.status(400).json({ error: "Le jeton d'accès API (Access Token) est obligatoire." });
        return;
      }

      const nowIso = new Date().toISOString();
      const candidate: StoredOrganizationSocialAccount = {
        id: `org-acc-${crypto.randomUUID()}`,
        platform,
        accountName,
        externalId,
        pageUrl:
          pageUrl ||
          (platform === 'facebook'
            ? `https://www.facebook.com/${encodeURIComponent(externalId)}`
            : undefined),
        active: true,
        connectedByUserId: req.adminUser!.sub,
        connectedByName: req.adminUser!.fullName,
        connectedByEmail: req.adminUser!.email,
        connectedAt: nowIso,
        accessToken: accessToken || undefined,
        apiKey: apiKey || undefined,
        apiSecret: apiSecret || undefined,
        accessTokenSecret: accessTokenSecret || undefined,
        webhookSecret: webhookSecret || undefined,
      };

      // Real platform verification (never simulate a valid connection)
      const verification = await verifySocialAccountConnection(candidate);
      if (!verification.ok) {
        res.status(400).json({
          error: `Connexion refusée par ${platform} : ${verification.detail}`,
        });
        return;
      }

      candidate.lastVerifiedAt = nowIso;
      candidate.lastVerificationStatus = 'ok';
      candidate.lastVerificationDetail = verification.detail;
      if (verification.verifiedName && !body['keepCustomName']) {
        candidate.accountName = accountName;
      }

      const updated = await commitState((s) => {
        if (!s.socialAccounts) s.socialAccounts = [];
        s.socialAccounts.unshift(candidate);
        appendActivity(
          s,
          req.adminUser!.email,
          `Connexion compte organisation (${platform})`,
          'réseaux sociaux',
          candidate.accountName,
        );
      });

      res.status(201).json({
        ok: true,
        verification,
        account: sanitizeSocialAccount(candidate),
        socialAccounts: getEffectiveOrganizationSocialAccounts(updated).map(sanitizeSocialAccount),
      });
    },
  );

  app.post(
    '/api/admin/social/accounts/:accountId/verify',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager']),
    async (req: AuthRequest, res) => {
      const { accountId } = req.params;
      const state = await getFullState();
      const perms = getUserEffectivePermissions(state, req.adminUser!);
      if (!perms.canConnectAccounts && !perms.canManagePermissions) {
        res.status(403).json({ error: 'Permission insuffisante pour tester cette connexion.' });
        return;
      }
      const account = getEffectiveOrganizationSocialAccounts(state).find((a) => a.id === accountId);
      if (!account) {
        res.status(404).json({ error: 'Compte social introuvable.' });
        return;
      }

      const verification = await verifySocialAccountConnection(account);
      const nowIso = new Date().toISOString();
      const updated = await commitState((s) => {
        const stored = (s.socialAccounts || []).find((a) => a.id === accountId);
        if (stored) {
          stored.lastVerifiedAt = nowIso;
          stored.lastVerificationStatus = verification.ok ? 'ok' : 'error';
          stored.lastVerificationDetail = verification.detail;
        }
      });

      res.status(verification.ok ? 200 : 400).json({
        ok: verification.ok,
        detail: verification.detail,
        socialAccounts: getEffectiveOrganizationSocialAccounts(updated).map(sanitizeSocialAccount),
      });
    },
  );

  app.put(
    '/api/admin/social/accounts/:accountId',
    requireAuth,
    requireRole(['super_admin']),
    async (req: AuthRequest, res) => {
      const { accountId } = req.params;
      const body = req.body as Record<string, unknown>;
      let found = false;
      const updated = await commitState((s) => {
        const stored = (s.socialAccounts || []).find((a) => a.id === accountId);
        if (!stored) return;
        found = true;
        if (typeof body['active'] === 'boolean') stored.active = body['active'];
        if (body['accountName']) stored.accountName = String(body['accountName']).trim().slice(0, 140);
        if (body['pageUrl'] !== undefined && isSafeUrl(String(body['pageUrl']))) {
          stored.pageUrl = String(body['pageUrl']).trim() || undefined;
        }
        appendActivity(
          s,
          req.adminUser!.email,
          stored.active ? 'Activation compte social organisation' : 'Mise en pause compte social',
          'réseaux sociaux',
          stored.accountName,
        );
      });
      if (!found) {
        res.status(404).json({ error: 'Compte social introuvable ou géré par variables serveur.' });
        return;
      }
      res.json({
        ok: true,
        socialAccounts: getEffectiveOrganizationSocialAccounts(updated).map(sanitizeSocialAccount),
      });
    },
  );

  app.delete(
    '/api/admin/social/accounts/:accountId',
    requireAuth,
    requireRole(['super_admin']),
    async (req: AuthRequest, res) => {
      const { accountId } = req.params;
      let removedName = '';
      const updated = await commitState((s) => {
        const target = (s.socialAccounts || []).find((a) => a.id === accountId);
        if (!target) return;
        removedName = target.accountName;
        s.socialAccounts = (s.socialAccounts || []).filter((a) => a.id !== accountId);
        appendActivity(
          s,
          req.adminUser!.email,
          'Déconnexion compte social organisation',
          'réseaux sociaux',
          removedName,
        );
      });
      if (!removedName) {
        res.status(404).json({ error: 'Compte social introuvable ou défini par configuration serveur (.env).' });
        return;
      }
      res.json({
        ok: true,
        socialAccounts: getEffectiveOrganizationSocialAccounts(updated).map(sanitizeSocialAccount),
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
      const confirmRepublish = body['confirmRepublish'] === true;

      const state = await getFullState();
      const perms = getUserEffectivePermissions(state, req.adminUser!);
      const article = state.articles.find((a) => a.id === id);
      if (!article) {
        res.status(404).json({ error: 'Article introuvable.' });
        return;
      }

      if (mode === 'manuel') {
        const platform = String(body['platform'] ?? 'facebook') as SocialDispatchRecord['platform'];
        const allowed = ['facebook', 'instagram', 'linkedin', 'twitter', 'whatsapp'];
        if (!allowed.includes(platform)) {
          res.status(400).json({ error: 'Plateforme non reconnue.' });
          return;
        }
        const rec: SocialDispatchRecord = {
          id: crypto.randomUUID(),
          platform,
          mode: 'manuel',
          status: 'succes',
          dispatchedAt: new Date().toISOString(),
          dispatchedById: req.adminUser!.sub,
          dispatchedByName: req.adminUser!.fullName,
          dispatchedByEmail: req.adminUser!.email,
        };
        const updated = await commitState((s) => {
          const target = s.articles.find((a) => a.id === id);
          if (!target) return;
          target.socialDispatches = [rec, ...(target.socialDispatches || [])];
          s.socialDispatchHistory = [
            { ...rec, articleId: target.id, articleTitle: target.title, articleSlug: target.slug },
            ...(s.socialDispatchHistory || []),
          ].slice(0, 300);
          appendActivity(s, req.adminUser!.email, `Partage ${platform}`, 'article', target.title);
        });
        res.json({ ok: true, articles: updated.articles });
        return;
      }

      if (!perms.canPublishDirect) {
        res.status(403).json({
          error:
            "Votre rôle ne dispose pas de la permission de publication directe. Utilisez « Soumettre pour validation ».",
        });
        return;
      }

      if (!article.published) {
        res.status(400).json({ error: 'Publiez d’abord l’article sur le site avant sa diffusion.' });
        return;
      }

      const activeOrgAccounts = getEffectiveOrganizationSocialAccounts(state).filter((a) => a.active);
      const allowedAccounts = filterAccountsForPermissions(activeOrgAccounts, perms);
      if (allowedAccounts.length === 0) {
        res.status(400).json({
          error:
            "Aucun compte social autorisé ou connecté pour votre profil. Demandez au Super Administrateur de connecter un compte ou d'ajuster vos autorisations.",
        });
        return;
      }

      const requestedIds = Array.isArray(body['accountIds'])
        ? (body['accountIds'] as unknown[]).map((x) => String(x)).filter(Boolean)
        : allowedAccounts.map((a) => a.id);

      const selectedAccounts = allowedAccounts.filter((a) => requestedIds.includes(a.id));
      if (selectedAccounts.length === 0) {
        res.status(403).json({
          error: 'Sélectionnez au moins un compte social auquel vous êtes autorisé à publier.',
        });
        return;
      }

      // Prevent accidental double-posting across administrators unless explicitly confirmed
      const existingSuccessAccountIds = new Set(
        (article.socialDispatches || [])
          .filter((d) => d.status !== 'echec' && d.mode === 'auto_api' && d.accountId)
          .map((d) => d.accountId!),
      );
      const blockedDuplicates = !confirmRepublish
        ? selectedAccounts.filter((a) => existingSuccessAccountIds.has(a.id))
        : [];
      const accountsToPublish = selectedAccounts.filter(
        (a) => confirmRepublish || !existingSuccessAccountIds.has(a.id),
      );

      if (accountsToPublish.length === 0) {
        res.status(409).json({
          error: `Cet article a déjà été publié sur ${blockedDuplicates.map((a) => a.accountName).join(', ')}. Cochez « Autoriser une republication » si vous souhaitez réellement publier à nouveau.`,
        });
        return;
      }

      const outcomes = await dispatchArticleToAccounts(
        accountsToPublish,
        article,
        getBaseUrl(req),
        customMessage,
      );

      const dispatchedAt = new Date().toISOString();
      const dispatchRecords: SocialDispatchRecord[] = outcomes.map((o) => ({
        id: crypto.randomUUID(),
        accountId: o.account.id,
        accountName: o.account.accountName,
        platform: o.account.platform,
        mode: 'auto_api' as const,
        status: o.ok ? 'succes' : 'echec',
        dispatchedAt,
        dispatchedById: req.adminUser!.sub,
        dispatchedByName: req.adminUser!.fullName,
        dispatchedByEmail: req.adminUser!.email,
        postUrl: o.postUrl,
        externalPostId: o.externalPostId,
        note: o.detail,
      }));

      await commitState((s) => {
        const target = s.articles.find((a) => a.id === id);
        if (target) {
          target.socialDispatches = [...dispatchRecords, ...(target.socialDispatches || [])];
        }
        s.socialDispatchHistory = [
          ...dispatchRecords.map((r) => ({
            ...r,
            articleId: article.id,
            articleTitle: article.title,
            articleSlug: article.slug,
          })),
          ...(s.socialDispatchHistory || []),
        ].slice(0, 300);

        const okNames = outcomes.filter((o) => o.ok).map((o) => o.account.accountName);
        if (okNames.length > 0) {
          appendActivity(
            s,
            req.adminUser!.email,
            'Diffusion réseaux sociaux OSEF-RDC',
            'article',
            `${article.title} → ${okNames.join(', ')}`,
          );
        }
      });

      const results = outcomes.map((o) => ({
        accountId: o.account.id,
        accountName: o.account.accountName,
        platform: o.account.platform,
        ok: o.ok,
        detail: o.detail,
        postUrl: o.postUrl,
      }));

      res.json({
        ok: outcomes.some((o) => o.ok),
        results,
        skippedDuplicates: blockedDuplicates.map((a) => a.accountName),
      });
    },
  );

  // Submit a social post draft for validation (Editors / Comm managers without direct publish permission)
  app.post(
    '/api/admin/articles/:id/publish-social-request',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager', 'editor']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const body = req.body as Record<string, unknown>;
      const customMessage = String(body['customMessage'] ?? '').trim().slice(0, 3000);

      const state = await getFullState();
      const perms = getUserEffectivePermissions(state, req.adminUser!);
      if (!perms.canScheduleOrSubmit && !perms.canPublishDirect) {
        res.status(403).json({ error: 'Vous n’êtes pas autorisé à soumettre des publications.' });
        return;
      }

      const article = state.articles.find((a) => a.id === id);
      if (!article) {
        res.status(404).json({ error: 'Article introuvable.' });
        return;
      }

      const activeOrgAccounts = getEffectiveOrganizationSocialAccounts(state).filter((a) => a.active);
      const allowedAccounts = filterAccountsForPermissions(activeOrgAccounts, perms);
      const requestedIds = Array.isArray(body['accountIds'])
        ? (body['accountIds'] as unknown[]).map((x) => String(x)).filter(Boolean)
        : allowedAccounts.map((a) => a.id);

      const validTargetIds = allowedAccounts
        .filter((a) => requestedIds.includes(a.id))
        .map((a) => a.id);

      if (validTargetIds.length === 0) {
        res.status(400).json({ error: 'Sélectionnez au moins un réseau social autorisé.' });
        return;
      }

      const requestItem: SocialPublishRequest = {
        id: crypto.randomUUID(),
        articleId: article.id,
        articleTitle: article.title,
        articleSlug: article.slug,
        customMessage:
          customMessage ||
          `${article.title}\n\n${article.excerpt || article.content.slice(0, 200)}`,
        targetAccountIds: validTargetIds,
        requestedById: req.adminUser!.sub,
        requestedByName: req.adminUser!.fullName,
        requestedByEmail: req.adminUser!.email,
        status: 'en_attente',
        createdAt: new Date().toISOString(),
      };

      const updated = await commitState((s) => {
        if (!s.socialPublishRequests) s.socialPublishRequests = [];
        s.socialPublishRequests.unshift(requestItem);
        appendActivity(
          s,
          req.adminUser!.email,
          'Demande de diffusion soumise pour validation',
          'réseaux sociaux',
          article.title,
        );
      });

      res.status(201).json({
        ok: true,
        request: requestItem,
        socialPublishRequests: updated.socialPublishRequests,
      });
    },
  );

  // Review & optionally execute a pending social publish request (Super Admin / Authorized Admin)
  app.post(
    '/api/admin/social/requests/:requestId/review',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager']),
    async (req: AuthRequest, res) => {
      const { requestId } = req.params;
      const body = req.body as Record<string, unknown>;
      const decision = body['decision'] === 'reject' ? 'reject' : 'approve';
      const reviewNote = String(body['reviewNote'] ?? '').trim().slice(0, 300);

      const state = await getFullState();
      const perms = getUserEffectivePermissions(state, req.adminUser!);
      if (!perms.canPublishDirect) {
        res.status(403).json({
          error: 'Seul un administrateur autorisé à publier peut valider cette demande.',
        });
        return;
      }

      const reqItem = (state.socialPublishRequests || []).find((r) => r.id === requestId);
      if (!reqItem) {
        res.status(404).json({ error: 'Demande de diffusion introuvable.' });
        return;
      }
      if (reqItem.status !== 'en_attente') {
        res.status(409).json({ error: 'Cette demande a déjà été traitée.' });
        return;
      }

      if (decision === 'reject') {
        const updated = await commitState((s) => {
          const item = (s.socialPublishRequests || []).find((r) => r.id === requestId);
          if (!item) return;
          item.status = 'refuse';
          item.reviewedByName = req.adminUser!.fullName;
          item.reviewedAt = new Date().toISOString();
          item.reviewNote = reviewNote || undefined;
          appendActivity(s, req.adminUser!.email, 'Refus demande diffusion', 'réseaux sociaux', item.articleTitle);
        });
        res.json({ ok: true, socialPublishRequests: updated.socialPublishRequests });
        return;
      }

      const article = state.articles.find((a) => a.id === reqItem.articleId);
      if (!article) {
        res.status(404).json({ error: 'Article associé introuvable.' });
        return;
      }

      const activeAccounts = getEffectiveOrganizationSocialAccounts(state).filter((a) => a.active);
      const reviewerAllowed = filterAccountsForPermissions(activeAccounts, perms);
      const targetAccounts = reviewerAllowed.filter((a) => reqItem.targetAccountIds.includes(a.id));
      if (targetAccounts.length === 0) {
        res.status(400).json({
          error: 'Aucun des comptes ciblés n’est actif ou autorisé.',
        });
        return;
      }

      // Publish the article first if still pending review
      if (!article.published) {
        article.published = true;
        article.reviewStatus = 'approved';
      }

      const outcomes = await dispatchArticleToAccounts(
        targetAccounts,
        article,
        getBaseUrl(req),
        reqItem.customMessage,
      );
      const anySuccess = outcomes.some((o) => o.ok);
      const dispatchedAt = new Date().toISOString();
      const dispatchRecords: SocialDispatchRecord[] = outcomes.map((o) => ({
        id: crypto.randomUUID(),
        accountId: o.account.id,
        accountName: o.account.accountName,
        platform: o.account.platform,
        mode: 'auto_api' as const,
        status: o.ok ? 'succes' : 'echec',
        dispatchedAt,
        dispatchedById: req.adminUser!.sub,
        dispatchedByName: `${req.adminUser!.fullName} (demandé par ${reqItem.requestedByName})`,
        dispatchedByEmail: req.adminUser!.email,
        postUrl: o.postUrl,
        externalPostId: o.externalPostId,
        note: o.detail,
      }));

      const updated = await commitState((s) => {
        const art = s.articles.find((a) => a.id === article.id);
        if (art) {
          art.published = true;
          art.reviewStatus = 'approved';
          art.socialDispatches = [...dispatchRecords, ...(art.socialDispatches || [])];
        }
        s.socialDispatchHistory = [
          ...dispatchRecords.map((r) => ({
            ...r,
            articleId: article.id,
            articleTitle: article.title,
            articleSlug: article.slug,
          })),
          ...(s.socialDispatchHistory || []),
        ].slice(0, 300);

        const item = (s.socialPublishRequests || []).find((r) => r.id === requestId);
        if (item && anySuccess) {
          item.status = 'approuve';
          item.reviewedByName = req.adminUser!.fullName;
          item.reviewedAt = dispatchedAt;
          item.reviewNote = reviewNote || undefined;
        }
        appendActivity(
          s,
          req.adminUser!.email,
          anySuccess ? 'Validation & diffusion sociale' : 'Échec diffusion sociale après validation',
          'réseaux sociaux',
          article.title,
        );
      });

      res.status(anySuccess ? 200 : 502).json({
        ok: anySuccess,
        results: outcomes.map((o) => ({
          accountId: o.account.id,
          accountName: o.account.accountName,
          platform: o.account.platform,
          ok: o.ok,
          detail: o.detail,
          postUrl: o.postUrl,
        })),
        socialPublishRequests: updated.socialPublishRequests,
      });
    },
  );

  app.put(
    '/api/admin/articles/:id',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager', 'editor']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const body = req.body as Record<string, unknown>;
      const coverImageUrl = body['coverImageUrl'] !== undefined ? String(body['coverImageUrl']).trim() : undefined;
      if (coverImageUrl !== undefined && !isSafeUrl(coverImageUrl)) {
        res.status(400).json({ error: "URL d'image invalide." });
        return;
      }

      const preState = await getFullState();
      const perms = getUserEffectivePermissions(preState, req.adminUser!);
      if (body['published'] === true && !perms.canPublishDirect) {
        res.status(403).json({
          error:
            "Votre compte n'a pas la permission de publier directement. Un administrateur autorisé doit valider la publication.",
        });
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
        if (coverImageUrl !== undefined) art.coverImageUrl = coverImageUrl;
        art.authorName = String(body['authorName'] ?? art.authorName).trim();
        if (body['documentId'] !== undefined) {
          art.documentId = String(body['documentId'] ?? '').trim() || undefined;
        }
        if (body['seoTitle'] !== undefined) {
          art.seoTitle = String(body['seoTitle'] ?? '').trim() || undefined;
        }
        if (body['seoDescription'] !== undefined) {
          art.seoDescription = String(body['seoDescription'] ?? '').trim() || undefined;
        }
        if (typeof body['published'] === 'boolean' && perms.canPublishDirect) {
          art.published = body['published'];
          art.reviewStatus = body['published'] ? 'approved' : 'pending_review';
        }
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

  // Newsletter Campaigns Studio (drafts, template preview HTML, and real SMTP/Resend dispatch)
  app.get(
    '/api/admin/newsletter/weekly-digest',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager']),
    async (req: AuthRequest, res) => {
      const state = await getFullState();
      const nowMs = Date.now();
      const sevenDaysAgoMs = nowMs - 7 * 24 * 60 * 60 * 1000;

      const publishedArticles = [...state.articles]
        .filter((a) => a.published)
        .sort((a, b) => new Date(b.publishedAt || b.createdAt).getTime() - new Date(a.publishedAt || a.createdAt).getTime());

      const weeklyArticles = publishedArticles.filter((a) => {
        const dt = new Date(a.publishedAt || a.createdAt).getTime();
        return !Number.isNaN(dt) && dt >= sevenDaysAgoMs;
      });
      const selected = (weeklyArticles.length > 0 ? weeklyArticles : publishedArticles).slice(0, 4);

      const weekStart = new Date(sevenDaysAgoMs).toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'short',
      });
      const weekEnd = new Date(nowMs).toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

      const summaryBullets = selected
        .map((a) => `• ${a.title} (${a.publishedAt})`)
        .join('\n');

      res.json({
        articlesCount: weeklyArticles.length,
        featuredArticleIds: selected.map((a) => a.id),
        heroImageUrl:
          selected.find((a) => a.coverImageUrl)?.coverImageUrl ||
          '/src/assets/images/osef-official/sensibilisation-communautaire.jpg',
        editionLabel: `Résumé de la semaine · ${weekStart} - ${weekEnd}`,
        subject: `Résumé hebdomadaire OSEF-RDC (${weekStart} – ${weekEnd})`,
        mainTitle: `Nos activités publiées cette semaine (${selected.length} actualité${selected.length > 1 ? 's' : ''})`,
        introText:
          weeklyArticles.length > 0
            ? `Découvrez les ${weeklyArticles.length} activité(s) et publication(s) mises en ligne cette semaine par nos équipes au Sud-Kivu et au Nord-Kivu.`
            : 'Retrouvez nos dernières publications de terrain et actions institutionnelles récentes.',
        mainBody: selected.length
          ? `Voici les points forts de nos interventions cette semaine :\n\n${summaryBullets}\n\nCliquez sur chaque article ci-dessous pour consulter les détails complets, les photos et les rapports.`
          : "Complétez ici le résumé des actions menées par l'équipe OSEF-RDC cette semaine.",
      });
    },
  );

  app.post(
    '/api/admin/newsletter/campaigns',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager']),
    async (req: AuthRequest, res) => {
      const body = req.body as Record<string, unknown>;
      const subject = String(body['subject'] ?? '').trim();
      const heroImageUrl = String(body['heroImageUrl'] ?? '').trim();
      if (subject.length < 3) {
        res.status(400).json({ error: "L'objet de la newsletter est requis." });
        return;
      }
      if (!isSafeUrl(heroImageUrl)) {
        res.status(400).json({ error: "URL d'image bannière invalide." });
        return;
      }

      const rawStyle = String(body['templateStyle'] ?? 'journal_hebdo') as NewsletterTemplateStyle;
      const templateStyle: NewsletterTemplateStyle = [
        'classique_osef',
        'journal_hebdo',
        'magazine_alterne',
      ].includes(rawStyle)
        ? rawStyle
        : 'journal_hebdo';

      const requestedStatus = body['status'] === 'programme' ? 'programme' : 'brouillon';
      const scheduledForRaw = String(body['scheduledFor'] ?? '').trim();
      let scheduledFor: string | undefined;
      if (requestedStatus === 'programme') {
        const ts = Date.parse(scheduledForRaw);
        if (!scheduledForRaw || Number.isNaN(ts)) {
          res.status(400).json({ error: 'Choisissez une date et une heure valides pour programmer l’envoi.' });
          return;
        }
        scheduledFor = new Date(ts).toISOString();
      }
      const weeklyRecurrence = body['weeklyRecurrence'] === 'hebdomadaire' ? 'hebdomadaire' : 'aucune';

      const now = new Date().toISOString();
      const campaign: NewsletterCampaign = {
        id: crypto.randomUUID(),
        templateStyle,
        editionLabel: String(body['editionLabel'] ?? 'Bulletin OSEF-RDC').trim().slice(0, 120),
        subject: subject.slice(0, 200),
        preheader: String(body['preheader'] ?? '').trim().slice(0, 250),
        heroImageUrl,
        greeting: String(body['greeting'] ?? 'Chers partenaires et amis,').trim().slice(0, 180),
        introText: String(body['introText'] ?? '').trim().slice(0, 1500),
        mainTitle: String(body['mainTitle'] ?? '').trim().slice(0, 200),
        mainBody: String(body['mainBody'] ?? '').trim().slice(0, 8000),
        featuredArticleIds: Array.isArray(body['featuredArticleIds'])
          ? (body['featuredArticleIds'] as unknown[]).map((x) => String(x)).slice(0, 6)
          : [],
        ctaLabel: String(body['ctaLabel'] ?? 'Découvrir nos actions').trim().slice(0, 100),
        ctaUrl: String(body['ctaUrl'] ?? '/publications').trim().slice(0, 300),
        footerNote: String(body['footerNote'] ?? '').trim().slice(0, 300),
        status: requestedStatus,
        scheduledFor,
        weeklyRecurrence,
        publicBaseUrl: getBaseUrl(req),
        sentCount: 0,
        failedCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      const updated = await commitState((state) => {
        state.newsletterCampaigns = [campaign, ...(state.newsletterCampaigns || [])];
        appendActivity(
          state,
          req.adminUser!.email,
          requestedStatus === 'programme' ? 'Programmation newsletter' : 'Création brouillon newsletter',
          'newsletter',
          campaign.subject,
        );
      });
      res.status(201).json({ campaign, newsletterCampaigns: updated.newsletterCampaigns });
    },
  );

  app.put(
    '/api/admin/newsletter/campaigns/:id',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const body = req.body as Record<string, unknown>;
      const heroImageUrl = String(body['heroImageUrl'] ?? '').trim();
      if (!isSafeUrl(heroImageUrl)) {
        res.status(400).json({ error: "URL d'image bannière invalide." });
        return;
      }

      const rawStyle = body['templateStyle'] as NewsletterTemplateStyle | undefined;
      const requestedStatus =
        body['status'] === 'programme'
          ? 'programme'
          : body['status'] === 'brouillon'
            ? 'brouillon'
            : undefined;
      const scheduledForRaw = body['scheduledFor'] !== undefined ? String(body['scheduledFor'] ?? '').trim() : undefined;

      if (requestedStatus === 'programme') {
        const ts = scheduledForRaw ? Date.parse(scheduledForRaw) : NaN;
        if (!scheduledForRaw || Number.isNaN(ts)) {
          res.status(400).json({ error: 'Choisissez une date et une heure valides pour programmer l’envoi.' });
          return;
        }
      }

      let found = false;
      const updated = await commitState((state) => {
        const list = state.newsletterCampaigns || [];
        const camp = list.find((c) => c.id === id);
        if (!camp) return;
        found = true;
        if (rawStyle && ['classique_osef', 'journal_hebdo', 'magazine_alterne'].includes(rawStyle)) {
          camp.templateStyle = rawStyle;
        }
        camp.editionLabel = String(body['editionLabel'] ?? camp.editionLabel).trim().slice(0, 120);
        camp.subject = String(body['subject'] ?? camp.subject).trim().slice(0, 200);
        camp.preheader = String(body['preheader'] ?? camp.preheader).trim().slice(0, 250);
        camp.heroImageUrl = heroImageUrl;
        camp.greeting = String(body['greeting'] ?? camp.greeting).trim().slice(0, 180);
        camp.introText = String(body['introText'] ?? camp.introText).trim().slice(0, 1500);
        camp.mainTitle = String(body['mainTitle'] ?? camp.mainTitle).trim().slice(0, 200);
        camp.mainBody = String(body['mainBody'] ?? camp.mainBody).trim().slice(0, 8000);
        if (Array.isArray(body['featuredArticleIds'])) {
          camp.featuredArticleIds = (body['featuredArticleIds'] as unknown[]).map((x) => String(x)).slice(0, 6);
        }
        camp.ctaLabel = String(body['ctaLabel'] ?? camp.ctaLabel).trim().slice(0, 100);
        camp.ctaUrl = String(body['ctaUrl'] ?? camp.ctaUrl).trim().slice(0, 300);
        camp.footerNote = String(body['footerNote'] ?? camp.footerNote).trim().slice(0, 300);
        if (body['weeklyRecurrence'] === 'hebdomadaire' || body['weeklyRecurrence'] === 'aucune') {
          camp.weeklyRecurrence = body['weeklyRecurrence'];
        }
        if (requestedStatus === 'programme' && scheduledForRaw) {
          camp.status = 'programme';
          camp.scheduledFor = new Date(Date.parse(scheduledForRaw)).toISOString();
          camp.lastScheduleError = undefined;
        } else if (requestedStatus === 'brouillon') {
          camp.status = 'brouillon';
          camp.scheduledFor = undefined;
          camp.lastScheduleError = undefined;
        }
        camp.publicBaseUrl = getBaseUrl(req);
        camp.updatedAt = new Date().toISOString();
      });

      if (!found) {
        res.status(404).json({ error: 'Modèle de newsletter introuvable.' });
        return;
      }
      res.json({ newsletterCampaigns: updated.newsletterCampaigns });
    },
  );

  app.delete(
    '/api/admin/newsletter/campaigns/:id',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const updated = await commitState((state) => {
        state.newsletterCampaigns = (state.newsletterCampaigns || []).filter((c) => c.id !== id);
      });
      res.json({ newsletterCampaigns: updated.newsletterCampaigns });
    },
  );

  const inFlightNewsletterCampaignIds = new Set<string>();

  async function executeNewsletterCampaignDispatch(
    campaignId: string,
    baseUrl: string,
    actorEmail: string,
    isScheduledRun = false,
  ): Promise<{
    ok: boolean;
    error?: string;
    sentCount: number;
    failedCount: number;
    campaigns?: NewsletterCampaign[];
  }> {
    if (inFlightNewsletterCampaignIds.has(campaignId)) {
      return { ok: false, error: 'Envoi déjà en cours pour cette campagne.', sentCount: 0, failedCount: 0 };
    }
    inFlightNewsletterCampaignIds.add(campaignId);
    try {
      const state = await getFullState();
      const campaign = (state.newsletterCampaigns || []).find((c) => c.id === campaignId);
      if (!campaign) {
        return { ok: false, error: 'Newsletter introuvable.', sentCount: 0, failedCount: 0 };
      }

      const eff = getEffectiveIntegrations(state);
      if (!(eff.smtpHost && eff.smtpUser && eff.smtpPass) && !eff.resendApiKey) {
        const msg =
          "Aucun service d'envoi email configuré. Renseignez vos paramètres SMTP ou clé Resend dans Studio Newsletter → Configurer l'envoi Email.";
        if (isScheduledRun) {
          await commitState((s) => {
            const target = (s.newsletterCampaigns || []).find((c) => c.id === campaignId);
            if (target) {
              target.lastScheduleError = msg;
              target.status = 'brouillon';
            }
          });
        }
        return { ok: false, error: msg, sentCount: 0, failedCount: 0 };
      }

      const recipients = state.subscribers.filter((s) => s.status === 'actif');
      if (recipients.length === 0) {
        const msg = 'Aucun abonné actif dans la liste de diffusion.';
        if (isScheduledRun) {
          await commitState((s) => {
            const target = (s.newsletterCampaigns || []).find((c) => c.id === campaignId);
            if (target) {
              target.lastScheduleError = msg;
              target.status = 'brouillon';
            }
          });
        }
        return { ok: false, error: msg, sentCount: 0, failedCount: 0 };
      }

      let sentCount = 0;
      let failedCount = 0;
      let lastError = '';

      for (const sub of recipients) {
        try {
          const html = renderNewsletterHtml(campaign, state, baseUrl, sub.unsubscribeToken);
          const result = await sendEmailWithEffectiveConfig(
            eff,
            sub.email,
            campaign.subject,
            html,
            state.settings.acronym || 'OSEF-RDC',
          );
          if (result.ok) {
            sentCount += 1;
          } else {
            failedCount += 1;
            lastError = result.error || '';
          }
        } catch (err) {
          failedCount += 1;
          lastError = err instanceof Error ? err.message : 'Erreur SMTP';
        }
      }

      const updated = await commitState((s) => {
        const target = (s.newsletterCampaigns || []).find((c) => c.id === campaignId);
        if (!target) return;
        target.sentCount += sentCount;
        target.failedCount += failedCount;
        if (sentCount > 0) {
          const nowIso = new Date().toISOString();
          target.sentAt = nowIso;
          target.lastScheduleError = undefined;
          if (isScheduledRun && target.weeklyRecurrence === 'hebdomadaire' && target.scheduledFor) {
            const nextMs = Math.max(Date.now(), Date.parse(target.scheduledFor)) + 7 * 24 * 60 * 60 * 1000;
            target.scheduledFor = new Date(nextMs).toISOString();
            target.status = 'programme';
          } else {
            target.status = 'envoye';
            target.scheduledFor = undefined;
          }
        } else if (isScheduledRun) {
          target.lastScheduleError = lastError || 'Échec SMTP/Resend lors de l’envoi programmé.';
          target.status = 'brouillon';
        }
        target.updatedAt = new Date().toISOString();
        appendActivity(
          s,
          actorEmail,
          isScheduledRun ? 'Envoi newsletter programmée' : 'Envoi newsletter',
          'newsletter',
          `${target.subject} (${sentCount}/${recipients.length} envoyés)`,
        );
      });

      if (sentCount === 0) {
        return {
          ok: false,
          error: `Échec de l'envoi (${lastError || 'vérifiez vos identifiants SMTP/Resend'}).`,
          sentCount,
          failedCount,
        };
      }

      return { ok: true, sentCount, failedCount, campaigns: updated.newsletterCampaigns };
    } finally {
      inFlightNewsletterCampaignIds.delete(campaignId);
    }
  }

  async function processScheduledNewsletters(): Promise<void> {
    try {
      const state = await getFullState();
      const nowMs = Date.now();
      const dueCampaigns = (state.newsletterCampaigns || []).filter((c) => {
        if (c.status !== 'programme' || !c.scheduledFor) return false;
        const ts = Date.parse(c.scheduledFor);
        return !Number.isNaN(ts) && ts <= nowMs;
      });
      for (const camp of dueCampaigns) {
        const fallbackBase =
          (process.env['APP_URL'] && process.env['APP_URL'].startsWith('http')
            ? process.env['APP_URL'].replace(/\/$/, '')
            : camp.publicBaseUrl) || `http://localhost:${PORT}`;
        await executeNewsletterCampaignDispatch(
          camp.id,
          fallbackBase,
          'planificateur@osef-rdc.org',
          true,
        );
      }
    } catch (err) {
      console.error('Scheduled newsletter runner error:', err);
    }
  }

  app.post(
    '/api/admin/newsletter/campaigns/:id/send',
    requireAuth,
    requireRole(['super_admin', 'admin', 'comm_manager']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const body = req.body as Record<string, unknown>;
      const testEmail = String(body['testEmail'] ?? '').trim().toLowerCase();
      const baseUrl = getBaseUrl(req);

      const state = await getFullState();
      const campaign = (state.newsletterCampaigns || []).find((c) => c.id === id);
      if (!campaign) {
        res.status(404).json({ error: 'Newsletter introuvable.' });
        return;
      }

      const eff = getEffectiveIntegrations(state);
      if (!(eff.smtpHost && eff.smtpUser && eff.smtpPass) && !eff.resendApiKey) {
        res.status(400).json({
          error:
            "Aucun service d'envoi email configuré. Renseignez vos paramètres SMTP (ex. Gmail + mot de passe d'application) ou clé Resend directement dans l'onglet Configuration Email ci-dessus.",
        });
        return;
      }

      if (testEmail) {
        if (!isValidEmail(testEmail)) {
          res.status(400).json({ error: 'Adresse email de test invalide.' });
          return;
        }
        try {
          const html = renderNewsletterHtml(campaign, state, baseUrl);
          const sendRes = await sendEmailWithEffectiveConfig(
            eff,
            testEmail,
            `[TEST] ${campaign.subject}`,
            html,
            state.settings.acronym || 'OSEF-RDC',
          );
          if (!sendRes.ok) {
            res.status(502).json({ error: sendRes.error || "Échec de l'envoi test." });
            return;
          }
          res.json({ ok: true, sentCount: 1, mode: 'test' });
        } catch (err) {
          res.status(502).json({
            error: `Erreur SMTP/Email : ${err instanceof Error ? err.message : 'connexion refusée'}.`,
          });
        }
        return;
      }

      const outcome = await executeNewsletterCampaignDispatch(
        id,
        baseUrl,
        req.adminUser!.email,
        false,
      );
      if (!outcome.ok) {
        res.status(outcome.error?.includes('introuvable') ? 404 : outcome.error?.includes('Aucun') ? 400 : 502).json({
          error: outcome.error,
        });
        return;
      }

      res.json({
        ok: true,
        sentCount: outcome.sentCount,
        failedCount: outcome.failedCount,
        newsletterCampaigns: outcome.campaigns,
      });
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
          sessionVersion: 1,
          passwordHash: hashPassword(password),
          createdAt: new Date().toISOString(),
        });
        appendActivity(s, req.adminUser!.email, 'Création utilisateur', 'utilisateur', `${fullName} (${role})`);
      });
      res.status(201).json({
        users: updated.users.map((u) => sanitizeUser(u, updated.adminSessions)),
      });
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
      const expiresAt = Date.now() + 1000 * 60 * 60 * 24 * 30; // 30 days to activate, then permanent once active

      const updated = await commitState((s) => {
        const existing = s.users.find((u) => u.email.toLowerCase() === email);
        if (existing) {
          existing.fullName = fullName;
          existing.role = role;
          existing.active = false;
          existing.approvalStatus = 'invited';
          existing.inviteTokenHash = tokenHash;
          existing.inviteTokenExpiresAt = expiresAt;
          revokeUserSessions(s, existing.id, true);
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
          sessionVersion: 1,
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
        expiresInHours: 720,
        users: updated.users.map((u) => sanitizeUser(u, updated.adminSessions)),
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
      const expiresAt = Date.now() + 1000 * 60 * 60 * 24 * 30; // 30 days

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
        revokeUserSessions(s, u.id, true);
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
        expiresInHours: 720,
        users: updated.users.map((u) => sanitizeUser(u, updated.adminSessions)),
      });
    },
  );

  app.post(
    '/api/admin/users/:id/disconnect',
    requireAuth,
    requireRole(['super_admin']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      if (id === req.adminUser!.sub) {
        res.status(400).json({
          error: 'Utilisez le bouton « Déconnexion » en haut du tableau de bord pour votre propre session.',
        });
        return;
      }

      let targetName = '';
      const updated = await commitState((s) => {
        const u = s.users.find((item) => item.id === id);
        if (!u) return;
        targetName = u.fullName;
        revokeUserSessions(s, u.id, true);
        appendActivity(
          s,
          req.adminUser!.email,
          'Déconnexion immédiate de session',
          'utilisateur',
          `${u.fullName} (${u.email})`,
        );
      });

      if (!targetName) {
        res.status(404).json({ error: 'Utilisateur introuvable.' });
        return;
      }

      res.json({
        ok: true,
        message: `${targetName} a été déconnecté(e) immédiatement de tous ses appareils.`,
        users: updated.users.map((u) => sanitizeUser(u, updated.adminSessions)),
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
          if (!body['socialPermissions']) {
            u.socialPermissions = resolveUserSocialPermissions(role);
          }
        }
        if (typeof active === 'boolean') {
          u.active = active;
          if (active) {
            u.approvalStatus = 'active';
          } else {
            revokeUserSessions(s, u.id, true);
          }
        }
        appendActivity(s, req.adminUser!.email, 'Modification rôle/statut utilisateur', 'utilisateur', u.fullName);
      });
      res.json({ users: updated.users.map((u) => sanitizeUser(u, updated.adminSessions)) });
    },
  );

  app.put(
    '/api/admin/users/:id/permissions',
    requireAuth,
    requireRole(['super_admin']),
    async (req: AuthRequest, res) => {
      const { id } = req.params;
      const body = req.body as Record<string, unknown>;
      const rawPerms = (body['socialPermissions'] || body) as Partial<SocialPermissions>;

      let found = false;
      const updated = await commitState((s) => {
        const u = s.users.find((item) => item.id === id);
        if (!u) return;
        found = true;
        u.socialPermissions = resolveUserSocialPermissions(u.role, rawPerms);
        appendActivity(
          s,
          req.adminUser!.email,
          'Modification permissions réseaux sociaux',
          'utilisateur',
          `${u.fullName} (${u.role})`,
        );
      });

      if (!found) {
        res.status(404).json({ error: 'Utilisateur introuvable.' });
        return;
      }
      res.json({
        ok: true,
        users: updated.users.map((u) => sanitizeUser(u, updated.adminSessions)),
      });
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
        revokeUserSessions(s, id, true);
        s.users = s.users.filter((u) => u.id !== id);
        if (target) {
          appendActivity(s, req.adminUser!.email, 'Suppression utilisateur', 'utilisateur', target.email);
        }
      });
      res.json({ users: updated.users.map((u) => sanitizeUser(u, updated.adminSessions)) });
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
    setTimeout(() => {
      void processScheduledNewsletters();
    }, 8000);
    setInterval(() => {
      void processScheduledNewsletters();
    }, 60_000);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
