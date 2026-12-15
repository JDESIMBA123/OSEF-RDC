import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Send,
  Share2,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  FacebookBrandIcon,
  LinkedInBrandIcon,
  XBrandIcon,
} from '../../components/SocialBrandIcons';
import type {
  OrganizationSocialAccountPublic,
  SocialDispatchHistoryEntry,
  SocialPermissions,
  SocialPlatform,
  SocialPublishRequest,
} from '../../types/osef';

function InstagramBrandIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2zm0 1.8A3.95 3.95 0 0 0 3.8 7.75v8.5a3.95 3.95 0 0 0 3.95 3.95h8.5a3.95 3.95 0 0 0 3.95-3.95v-8.5a3.95 3.95 0 0 0-3.95-3.95h-8.5zm9.45 1.4a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 1.8A3.2 3.2 0 1 0 12 15.2 3.2 3.2 0 0 0 12 8.8z" />
    </svg>
  );
}

export function SocialPlatformIcon({
  platform,
  className = 'w-4 h-4',
}: {
  platform: SocialPlatform | 'whatsapp';
  className?: string;
}) {
  if (platform === 'facebook') return <FacebookBrandIcon className={`${className} text-[#1877F2]`} />;
  if (platform === 'linkedin') return <LinkedInBrandIcon className={`${className} text-[#0A66C2]`} />;
  if (platform === 'twitter') return <XBrandIcon className={`${className} text-slate-900`} />;
  if (platform === 'instagram') return <InstagramBrandIcon className={`${className} text-[#E4405F]`} />;
  return <Share2 className={`${className} text-[#1B6B4A]`} />;
}

export const SOCIAL_PLATFORM_LABELS: Record<SocialPlatform, string> = {
  facebook: 'Facebook (Page)',
  instagram: 'Instagram (Professionnel)',
  linkedin: 'LinkedIn (Page Organisation)',
  twitter: 'X / Twitter',
  webhook: 'Passerelle Webhook (Make / Zapier / n8n)',
};

interface SocialHubPanelProps {
  accounts: OrganizationSocialAccountPublic[];
  permissions: SocialPermissions;
  requests: SocialPublishRequest[];
  history: SocialDispatchHistoryEntry[];
  adminFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onRefresh: () => Promise<void>;
  notify: (msg: string, isError?: boolean) => void;
}

export function SocialHubPanel({
  accounts,
  permissions,
  requests,
  history,
  adminFetch,
  onRefresh,
  notify,
}: SocialHubPanelProps) {
  const [platform, setPlatform] = useState<SocialPlatform>('facebook');
  const [accountName, setAccountName] = useState('');
  const [externalId, setExternalId] = useState('');
  const [pageUrl, setPageUrl] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [useTwitterOAuth1, setUseTwitterOAuth1] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [accessTokenSecret, setAccessTokenSecret] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const pendingRequests = requests.filter((r) => r.status === 'en_attente');

  const resetForm = () => {
    setAccountName('');
    setExternalId('');
    setPageUrl('');
    setAccessToken('');
    setApiKey('');
    setApiSecret('');
    setAccessTokenSecret('');
    setWebhookSecret('');
  };

  const handleConnectAccount = async (e: FormEvent) => {
    e.preventDefault();
    setConnecting(true);
    try {
      const payload: Record<string, unknown> = {
        platform,
        accountName: accountName.trim(),
        externalId: externalId.trim(),
        pageUrl: pageUrl.trim() || undefined,
      };
      if (platform === 'webhook') {
        if (webhookSecret.trim()) payload.webhookSecret = webhookSecret.trim();
      } else {
        payload.accessToken = accessToken.trim();
      }
      if (platform === 'twitter' && useTwitterOAuth1) {
        payload.apiKey = apiKey.trim();
        payload.apiSecret = apiSecret.trim();
        payload.accessTokenSecret = accessTokenSecret.trim();
      }

      const res = await adminFetch('/api/admin/social/accounts', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        error?: string;
        verification?: { detail?: string };
      };
      if (!res.ok) {
        notify(json.error || 'Connexion refusée par la plateforme.', true);
        return;
      }
      resetForm();
      notify(
        json.verification?.detail ||
          "Compte social officiel vérifié et enregistré pour toute l'organisation OSEF-RDC.",
      );
      await onRefresh();
    } finally {
      setConnecting(false);
    }
  };

  const handleVerifyAccount = async (acc: OrganizationSocialAccountPublic) => {
    setVerifyingId(acc.id);
    try {
      const res = await adminFetch(`/api/admin/social/accounts/${acc.id}/verify`, {
        method: 'POST',
      });
      const json = (await res.json()) as { ok?: boolean; detail?: string; error?: string };
      if (!res.ok || !json.ok) {
        notify(json.detail || json.error || `Échec vérification sur ${acc.accountName}.`, true);
      } else {
        notify(`${acc.accountName} : ${json.detail || 'Connexion vérifiée.'}`);
      }
      await onRefresh();
    } finally {
      setVerifyingId(null);
    }
  };

  const handleToggleAccount = async (acc: OrganizationSocialAccountPublic) => {
    const res = await adminFetch(`/api/admin/social/accounts/${acc.id}`, {
      method: 'PUT',
      body: JSON.stringify({ active: !acc.active }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify(json.error || 'Impossible de modifier ce compte.', true);
      return;
    }
    notify(acc.active ? `${acc.accountName} mis en pause.` : `${acc.accountName} réactivé.`);
    await onRefresh();
  };

  const handleDeleteAccount = async (acc: OrganizationSocialAccountPublic) => {
    const res = await adminFetch(`/api/admin/social/accounts/${acc.id}`, {
      method: 'DELETE',
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify(json.error || 'Impossible de déconnecter ce compte.', true);
      return;
    }
    notify(`Compte officiel ${acc.accountName} déconnecté.`);
    await onRefresh();
  };

  const handleReviewRequest = async (reqId: string, decision: 'approve' | 'reject') => {
    setReviewingId(reqId);
    try {
      const res = await adminFetch(`/api/admin/social/requests/${reqId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      const json = (await res.json()) as {
        error?: string;
        ok?: boolean;
        results?: Array<{ accountName: string; ok: boolean; detail: string }>;
      };
      if (!res.ok) {
        notify(
          json.error ||
            (json.results ? json.results.map((r) => `${r.accountName}: ${r.detail}`).join(' | ') : 'Échec du traitement.'),
          true,
        );
      } else if (decision === 'reject') {
        notify('Demande de diffusion refusée.');
      } else {
        const okList = (json.results || []).filter((r) => r.ok).map((r) => r.accountName);
        notify(`Demande validée et publiée sur : ${okList.join(', ')}.`);
      }
      await onRefresh();
    } finally {
      setReviewingId(null);
    }
  };

  const externalIdLabel: Record<SocialPlatform, { label: string; placeholder: string }> = {
    facebook: {
      label: 'Identifiant numérique de la Page Facebook *',
      placeholder: 'Ex. 100084838514148',
    },
    instagram: {
      label: 'Identifiant compte Instagram Business (Graph API) *',
      placeholder: 'Ex. 17841400000000000',
    },
    linkedin: {
      label: 'URN Organisation LinkedIn *',
      placeholder: 'Ex. urn:li:organization:12345678',
    },
    twitter: {
      label: 'Nom d’utilisateur X officiel *',
      placeholder: 'Ex. osef_rdc',
    },
    webhook: {
      label: 'URL HTTPS Webhook (Make / Zapier / n8n) *',
      placeholder: 'https://hook.eu2.make.com/...',
    },
  };

  return (
    <div className="space-y-6">
      {/* 1. User Governance Rights Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#1B6B4A]" />
            <h2 className="font-serif text-base font-semibold text-[#0F3460]">
              Gouvernance des comptes sociaux OSEF-RDC &amp; vos droits actifs
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Jetons stockés de façon sécurisée côté serveur (jamais affichés)
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3">
            <p className="text-slate-500">Connexion comptes officiels</p>
            <p className="font-semibold text-[#0F3460] mt-0.5">
              {permissions.canConnectAccounts ? 'Autorisé' : 'Géré par Super Admin'}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3">
            <p className="text-slate-500">Diffusion sur les réseaux</p>
            <p className="font-semibold text-[#0F3460] mt-0.5">
              {permissions.canPublishDirect
                ? 'Publication directe autorisée'
                : permissions.canScheduleOrSubmit
                  ? 'Préparation & soumission pour validation'
                  : 'Lecture seule'}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3">
            <p className="text-slate-500">Périmètre des Pages</p>
            <p className="font-semibold text-[#0F3460] mt-0.5">
              {permissions.allowedSocialAccountIds === 'all'
                ? 'Tous les comptes OSEF-RDC'
                : `${permissions.allowedSocialAccountIds.length} compte(s) autorisé(s)`}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3">
            <p className="text-slate-500">Historique de traçabilité</p>
            <p className="font-semibold text-[#0F3460] mt-0.5">
              {permissions.canViewAllHistory
                ? 'Historique complet organisation'
                : 'Vos propres diffusions'}
            </p>
          </div>
        </div>
      </div>

      {/* 2. Connected Organization Social Accounts */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
              Comptes sociaux officiels de l’organisation OSEF-RDC ({accounts.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ces connexions appartiennent à OSEF-RDC : tout administrateur autorisé peut diffuser dessus sans reconnecter de jetons.
            </p>
          </div>
        </div>

        {accounts.length === 0 ? (
          <div className="p-6 text-xs text-slate-600 space-y-2">
            <p>Aucun compte social officiel n’est encore connecté pour votre profil ou pour l’organisation.</p>
            {permissions.canConnectAccounts && (
              <p className="text-slate-500">
                Utilisez le formulaire ci-dessous pour connecter une Page Facebook, Instagram, LinkedIn, X ou un Webhook OSEF-RDC.
              </p>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="h-10 w-10 rounded-lg border border-slate-200 bg-white flex items-center justify-center shrink-0 mt-0.5">
                    <SocialPlatformIcon platform={acc.platform} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-sm text-[#0F3460]">{acc.accountName}</p>
                      <span
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                          acc.active
                            ? 'bg-[#E8F3EE] text-[#1B6B4A]'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {acc.active ? 'Actif' : 'En pause'}
                      </span>
                      {acc.isEnvManaged && (
                        <span className="inline-flex items-center rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                          Configuré serveur
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 font-mono truncate">
                      {SOCIAL_PLATFORM_LABELS[acc.platform]} · ID: {acc.externalId}
                      {acc.tokenHint ? ` · Jeton ${acc.tokenHint}` : ''}
                    </p>
                    <p className="text-xs text-slate-500">
                      Connecté par <strong className="text-slate-700">{acc.connectedByName}</strong> le{' '}
                      {acc.connectedAt.slice(0, 10)}
                      {acc.lastVerifiedAt
                        ? ` · Dernier test : ${acc.lastVerifiedAt.slice(0, 16).replace('T', ' ')}`
                        : ''}
                    </p>
                    {acc.lastVerificationDetail && (
                      <p
                        className={`text-xs flex items-center gap-1.5 ${
                          acc.lastVerificationStatus === 'error'
                            ? 'text-red-600'
                            : 'text-[#1B6B4A]'
                        }`}
                      >
                        {acc.lastVerificationStatus === 'error' ? (
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{acc.lastVerificationDetail}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {acc.pageUrl && (
                    <a
                      href={acc.pageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F3460] hover:bg-slate-50"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Voir Page
                    </a>
                  )}
                  {(permissions.canConnectAccounts || permissions.canManagePermissions) && (
                    <button
                      type="button"
                      disabled={verifyingId === acc.id}
                      onClick={() => handleVerifyAccount(acc)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0F3460] hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${verifyingId === acc.id ? 'animate-spin' : ''}`} />
                      {verifyingId === acc.id ? 'Vérification...' : 'Tester connexion'}
                    </button>
                  )}
                  {permissions.canManagePermissions && !acc.isEnvManaged && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleToggleAccount(acc)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {acc.active ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5" />
                            Mettre en pause
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5 text-[#1B6B4A]" />
                            Activer
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAccount(acc)}
                        aria-label={`Déconnecter ${acc.accountName}`}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Connect New Organization Account */}
      {permissions.canConnectAccounts && (
        <form
          onSubmit={handleConnectAccount}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div>
            <h3 className="font-serif text-lg font-semibold text-[#0F3460]">
              Connecter un compte social officiel OSEF-RDC
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              Une seule connexion suffit pour toute l’organisation. La plateforme sociale est interrogée en direct avant l’enregistrement : aucune connexion invalide ne peut être simulée.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Réseau social *</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="facebook">Facebook (Page officielle)</option>
                <option value="instagram">Instagram (Compte professionnel)</option>
                <option value="linkedin">LinkedIn (Page organisation)</option>
                <option value="twitter">X / Twitter</option>
                <option value="webhook">Webhook Make / Zapier / n8n</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nom officiel de la Page / du Compte *
              </label>
              <input
                type="text"
                required
                placeholder="Ex. OSEF-RDC Page Officielle"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {externalIdLabel[platform].label}
              </label>
              <input
                type="text"
                required
                placeholder={externalIdLabel[platform].placeholder}
                value={externalId}
                onChange={(e) => setExternalId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Lien public du profil / de la Page (optionnel)
              </label>
              <input
                type="url"
                placeholder="https://..."
                value={pageUrl}
                onChange={(e) => setPageUrl(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            {platform === 'webhook' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Secret de signature HMAC (optionnel)
                </label>
                <input
                  type="password"
                  placeholder="Clé secrète partagée avec Make/Zapier"
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Jeton d’accès API officiel (Access Token) *
                </label>
                <input
                  type="password"
                  required
                  placeholder="Collez le jeton API officiel (stocké uniquement sur le serveur)"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}
          </div>

          {platform === 'twitter' && (
            <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-4 space-y-3">
              <label className="flex items-center gap-2 text-xs font-medium text-[#0F3460] cursor-pointer">
                <input
                  type="checkbox"
                  checked={useTwitterOAuth1}
                  onChange={(e) => setUseTwitterOAuth1(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Utiliser les clés OAuth 1.0a X (API Key + Secrets en plus de l’Access Token)
              </label>
              {useTwitterOAuth1 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="password"
                    required
                    placeholder="Consumer / API Key *"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <input
                    type="password"
                    required
                    placeholder="Consumer / API Secret *"
                    value={apiSecret}
                    onChange={(e) => setApiSecret(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <input
                    type="password"
                    required
                    placeholder="Access Token Secret *"
                    value={accessTokenSecret}
                    onChange={(e) => setAccessTokenSecret(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
              )}
            </div>
          )}

          {platform === 'instagram' && (
            <p className="text-xs text-slate-500">
              Note Meta Instagram : la publication automatique d’un article sur Instagram nécessite que l’image de couverture soit accessible publiquement en HTTPS.
            </p>
          )}

          <button
            type="submit"
            disabled={connecting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1B6B4A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#15573C] disabled:opacity-60 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {connecting ? 'Vérification API en direct...' : 'Vérifier et connecter ce compte officiel'}
          </button>
        </form>
      )}

      {/* 4. Pending Validation Requests */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-serif text-base font-semibold text-[#0F3460] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#D97706]" />
              Demandes de diffusion en attente de validation ({pendingRequests.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Publications préparées par les éditeurs ou responsables communication en attente d’approbation.
            </p>
          </div>
        </div>

        {requests.length === 0 ? (
          <p className="p-6 text-xs text-slate-500">Aucune demande de validation pour le moment.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {requests.slice(0, 15).map((reqItem) => {
              const targetNames = reqItem.targetAccountIds
                .map((id) => accounts.find((a) => a.id === id)?.accountName || id)
                .join(', ');
              return (
                <div key={reqItem.id} className="px-6 py-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-sm text-[#0F3460]">{reqItem.articleTitle}</p>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                            reqItem.status === 'approuve'
                              ? 'bg-[#E8F3EE] text-[#1B6B4A]'
                              : reqItem.status === 'refuse'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {reqItem.status === 'approuve'
                            ? 'Approuvé & publié'
                            : reqItem.status === 'refuse'
                              ? 'Refusé'
                              : 'En attente'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        Préparé par <strong className="text-slate-700">{reqItem.requestedByName}</strong> le{' '}
                        {reqItem.createdAt.slice(0, 16).replace('T', ' ')} · Réseaux ciblés :{' '}
                        <span className="text-[#0F3460] font-medium">{targetNames}</span>
                      </p>
                    </div>
                    {reqItem.status === 'en_attente' && permissions.canPublishDirect && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={reviewingId === reqItem.id}
                          onClick={() => handleReviewRequest(reqItem.id, 'approve')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B6B4A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#15573C] disabled:opacity-50 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {reviewingId === reqItem.id ? 'Publication...' : 'Approuver & Publier'}
                        </button>
                        <button
                          type="button"
                          disabled={reviewingId === reqItem.id}
                          onClick={() => handleReviewRequest(reqItem.id, 'reject')}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Refuser
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-slate-700 bg-[#F8FAFC] border border-slate-200 rounded-lg p-3 whitespace-pre-line">
                    {reqItem.customMessage}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5. Centralized Dispatch Audit History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="font-serif text-base font-semibold text-[#0F3460]">
            Historique centralisé des diffusions ({history.length})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Traçabilité complète : administrateur ayant lancé la diffusion, réseau, Page utilisée, date, statut et lien public.
          </p>
        </div>

        {history.length === 0 ? (
          <p className="p-6 text-xs text-slate-500">Aucune diffusion enregistrée pour le moment.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-5 py-3 font-medium">Publication</th>
                  <th className="px-5 py-3 font-medium">Réseau &amp; Page</th>
                  <th className="px-5 py-3 font-medium">Diffusé par</th>
                  <th className="px-5 py-3 font-medium">Statut</th>
                  <th className="px-5 py-3 font-medium text-right">Lien / Détail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {item.dispatchedAt.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="px-5 py-3 font-medium text-[#0F3460] max-w-[240px] truncate" title={item.articleTitle}>
                      {item.articleTitle}
                    </td>
                    <td className="px-5 py-3">
                      <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                        <SocialPlatformIcon platform={item.platform} className="w-3.5 h-3.5" />
                        {item.accountName || item.platform}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {item.dispatchedByName || item.dispatchedByEmail || 'Administrateur'}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-medium ${
                          item.status === 'echec'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-[#E8F3EE] text-[#1B6B4A]'
                        }`}
                      >
                        {item.status === 'echec' ? 'Échec' : 'Publié'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      {item.postUrl ? (
                        <a
                          href={item.postUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#0F3460] font-semibold hover:underline"
                        >
                          Voir le post
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="text-slate-500" title={item.note}>
                          {item.note ? item.note.slice(0, 52) : '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
