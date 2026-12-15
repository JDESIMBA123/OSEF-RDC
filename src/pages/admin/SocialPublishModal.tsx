import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Plus,
  Send,
  Share2,
  X,
} from 'lucide-react';
import type {
  ArticleItem,
  OrganizationSocialAccountPublic,
  SocialPermissions,
  SocialPlatform,
  UserRole,
} from '../../types/osef';
import { SOCIAL_PLATFORM_LABELS, SocialPlatformIcon } from './SocialHubPanel';

interface SocialPublishModalProps {
  article: ArticleItem;
  categoryName: string;
  userRole: UserRole;
  adminFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  notify: (msg: string, isError?: boolean) => void;
}

interface ConnectorsResponse {
  permissions?: SocialPermissions;
  accounts?: OrganizationSocialAccountPublic[];
}

export function SocialPublishModal({
  article,
  categoryName,
  userRole,
  adminFetch,
  onClose,
  onRefresh,
  notify,
}: SocialPublishModalProps) {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const articleUrl = `${origin}/publications/${article.slug}`;

  const defaultCopy = [
    `${categoryName.toUpperCase()} — ${article.title}`,
    '',
    article.excerpt || article.content.slice(0, 220) + (article.content.length > 220 ? '...' : ''),
    '',
    `Lire l'article complet sur notre site officiel : ${articleUrl}`,
    '',
    '#OSEFRDC #ProtectionEnfant #DroitsDesFemmes #SudKivu #NordKivu #RDC',
  ].join('\n');

  const [postCopy, setPostCopy] = useState(defaultCopy);
  const [copied, setCopied] = useState(false);
  const [accounts, setAccounts] = useState<OrganizationSocialAccountPublic[]>([]);
  const [permissions, setPermissions] = useState<SocialPermissions | null>(null);
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [confirmRepublish, setConfirmRepublish] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastResults, setLastResults] = useState<
    Array<{ accountName: string; platform: string; ok: boolean; detail: string; postUrl?: string }>
  >([]);

  // Quick inline account connection for authorized admins
  const [showQuickConnect, setShowQuickConnect] = useState(false);
  const [newPlatform, setNewPlatform] = useState<SocialPlatform>('facebook');
  const [newAccountName, setNewAccountName] = useState('');
  const [newExternalId, setNewExternalId] = useState('');
  const [newAccessToken, setNewAccessToken] = useState('');
  const [connectingAccount, setConnectingAccount] = useState(false);

  const alreadyPublishedByAccount = useMemo(() => {
    const map = new Map<string, { at: string; by: string; postUrl?: string }>();
    for (const d of article.socialDispatches || []) {
      if (d.mode === 'auto_api' && d.status !== 'echec' && d.accountId && !map.has(d.accountId)) {
        map.set(d.accountId, {
          at: d.dispatchedAt,
          by: d.dispatchedByName || d.dispatchedByEmail || 'Administrateur',
          postUrl: d.postUrl,
        });
      }
    }
    return map;
  }, [article.socialDispatches]);

  const loadConnectors = useCallback(async () => {
    try {
      const res = await adminFetch('/api/admin/social/connectors');
      if (res.ok) {
        const data = (await res.json()) as ConnectorsResponse;
        const loadedAccounts = (data.accounts || []).filter((a) => a.active);
        setAccounts(loadedAccounts);
        if (data.permissions) setPermissions(data.permissions);
        setSelectedAccountIds(
          loadedAccounts
            .filter((a) => !alreadyPublishedByAccount.has(a.id))
            .map((a) => a.id),
        );
      }
    } catch {
      // Ignore transient load errors
    }
  }, [adminFetch, alreadyPublishedByAccount]);

  useEffect(() => {
    void loadConnectors();
  }, [loadConnectors]);

  const canConnect =
    permissions?.canConnectAccounts ?? (userRole === 'super_admin' || userRole === 'admin');
  const canPublishDirect =
    permissions?.canPublishDirect ?? (userRole === 'super_admin' || userRole === 'admin');
  const canSubmitRequest = permissions?.canScheduleOrSubmit ?? true;

  const toggleAccount = (accountId: string) => {
    setSelectedAccountIds((prev) =>
      prev.includes(accountId) ? prev.filter((id) => id !== accountId) : [...prev, accountId],
    );
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(postCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('Copie manuelle requise dans la zone de texte.', true);
    }
  };

  const handleDirectPublish = async () => {
    if (selectedAccountIds.length === 0) {
      notify('Sélectionnez au moins un compte social officiel.', true);
      return;
    }
    setSubmitting(true);
    setLastResults([]);
    try {
      const res = await adminFetch(`/api/admin/articles/${article.id}/publish-social`, {
        method: 'POST',
        body: JSON.stringify({
          mode: 'auto_api',
          accountIds: selectedAccountIds,
          customMessage: postCopy,
          confirmRepublish,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        results?: Array<{
          accountName: string;
          platform: string;
          ok: boolean;
          detail: string;
          postUrl?: string;
        }>;
      };
      if (!res.ok) {
        notify(json.error || 'Échec lors de la diffusion.', true);
        return;
      }
      const results = json.results || [];
      setLastResults(results);
      const successes = results.filter((r) => r.ok).map((r) => r.accountName);
      const failures = results.filter((r) => !r.ok);
      if (successes.length > 0) {
        notify(`Publié en direct sur : ${successes.join(', ')}.`);
      }
      if (failures.length > 0) {
        notify(failures.map((f) => `${f.accountName}: ${f.detail}`).join(' | '), true);
      }
      await onRefresh();
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitRequest = async () => {
    if (selectedAccountIds.length === 0) {
      notify('Sélectionnez au moins un réseau social cible.', true);
      return;
    }
    setSubmitting(true);
    try {
      const res = await adminFetch(`/api/admin/articles/${article.id}/publish-social-request`, {
        method: 'POST',
        body: JSON.stringify({
          accountIds: selectedAccountIds,
          customMessage: postCopy,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify(json.error || 'Impossible de soumettre la demande.', true);
        return;
      }
      notify('Demande de diffusion soumise au Super Administrateur pour validation.');
      await onRefresh();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickConnect = async (e: FormEvent) => {
    e.preventDefault();
    setConnectingAccount(true);
    try {
      const payload: Record<string, unknown> = {
        platform: newPlatform,
        accountName: newAccountName.trim(),
        externalId: newExternalId.trim(),
      };
      if (newPlatform !== 'webhook') {
        payload.accessToken = newAccessToken.trim();
      }
      const res = await adminFetch('/api/admin/social/accounts', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify(json.error || 'Connexion refusée par la plateforme.', true);
        return;
      }
      setNewAccountName('');
      setNewExternalId('');
      setNewAccessToken('');
      setShowQuickConnect(false);
      notify('Compte officiel vérifié et ajouté pour toute l’organisation OSEF-RDC.');
      await Promise.all([loadConnectors(), onRefresh()]);
    } finally {
      setConnectingAccount(false);
    }
  };

  const selectedHasDuplicate = selectedAccountIds.some((id) => alreadyPublishedByAccount.has(id));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Diffuser l'article sur les réseaux sociaux OSEF-RDC"
      className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[#1B6B4A]" />
            <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
              Diffusion sur les comptes officiels OSEF-RDC
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {!article.published && canPublishDirect && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 text-xs text-amber-900">
              Cet article est en brouillon ou en attente de validation. Publiez-le d’abord sur le site pour lancer sa diffusion directe.
            </div>
          )}

          {/* Organization Connected Accounts Selector */}
          <div className="rounded-xl border border-[#1B6B4A]/25 bg-[#E8F3EE]/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0F3460]">
                Comptes sociaux autorisés de l’organisation ({accounts.length})
              </p>
              {canConnect && (
                <button
                  type="button"
                  onClick={() => setShowQuickConnect((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F3460] hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showQuickConnect ? 'Masquer' : 'Connecter un compte'}
                </button>
              )}
            </div>

            {accounts.length === 0 ? (
              <p className="text-xs text-slate-700 leading-relaxed">
                Aucun compte social officiel actif n’est accessible à votre profil. Connectez un compte dans l’onglet{' '}
                <strong>Réseaux sociaux</strong> ou demandez l’accès au Super Administrateur.
              </p>
            ) : (
              <div className="space-y-2">
                {accounts.map((acc) => {
                  const prev = alreadyPublishedByAccount.get(acc.id);
                  const checked = selectedAccountIds.includes(acc.id);
                  return (
                    <label
                      key={acc.id}
                      className={`flex items-start justify-between gap-3 rounded-lg border bg-white px-3.5 py-2.5 cursor-pointer transition-colors ${
                        checked ? 'border-[#1B6B4A]' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAccount(acc.id)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <SocialPlatformIcon platform={acc.platform} className="w-4 h-4 shrink-0" />
                            <span className="text-xs font-semibold text-[#0F3460] truncate">
                              {acc.accountName}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              ({SOCIAL_PLATFORM_LABELS[acc.platform]})
                            </span>
                          </div>
                          {prev && (
                            <p className="text-[11px] text-amber-700 mt-1 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              Déjà publié le {prev.at.slice(0, 16).replace('T', ' ')} par {prev.by}
                            </p>
                          )}
                        </div>
                      </div>
                      {prev?.postUrl && (
                        <a
                          href={prev.postUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F3460] hover:underline shrink-0"
                        >
                          Post
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </label>
                  );
                })}
              </div>
            )}

            {selectedHasDuplicate && canPublishDirect && (
              <label className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmRepublish}
                  onChange={(e) => setConfirmRepublish(e.target.checked)}
                  className="h-4 w-4 rounded border-amber-400"
                />
                <span>
                  Autoriser une nouvelle publication sur les comptes déjà diffusés (anti-doublon)
                </span>
              </label>
            )}

            {accounts.length > 0 && (
              <div className="pt-1">
                {canPublishDirect ? (
                  <button
                    type="button"
                    disabled={
                      submitting ||
                      !article.published ||
                      selectedAccountIds.length === 0 ||
                      (selectedHasDuplicate && !confirmRepublish)
                    }
                    onClick={handleDirectPublish}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B6B4A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#15573C] disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    {submitting
                      ? 'Publication directe en cours...'
                      : `Publier maintenant sur ${selectedAccountIds.length} compte(s) sélectionné(s)`}
                  </button>
                ) : canSubmitRequest ? (
                  <button
                    type="button"
                    disabled={submitting || selectedAccountIds.length === 0}
                    onClick={handleSubmitRequest}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F3460] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0A2545] disabled:opacity-50 cursor-pointer"
                  >
                    <Clock className="w-4 h-4" />
                    {submitting
                      ? 'Envoi en validation...'
                      : 'Soumettre cette diffusion pour validation (Super Admin)'}
                  </button>
                ) : null}
              </div>
            )}
          </div>

          {/* Live Results After Dispatch */}
          {lastResults.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-2">
              <p className="text-xs font-semibold text-[#0F3460]">Résultat réel des API sociales :</p>
              <ul className="space-y-1.5 text-xs">
                {lastResults.map((r, i) => (
                  <li key={`${r.accountName}-${i}`} className="flex items-center justify-between gap-2">
                    <span className={r.ok ? 'text-[#1B6B4A] font-medium' : 'text-red-600 font-medium'}>
                      {r.ok ? <CheckCircle2 className="inline w-3.5 h-3.5 mr-1" /> : null}
                      {r.accountName} ({r.platform}) : {r.detail}
                    </span>
                    {r.postUrl && (
                      <a
                        href={r.postUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#0F3460] hover:underline shrink-0"
                      >
                        Ouvrir
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Quick Inline Org Account Connect (for authorized Admins) */}
          {showQuickConnect && canConnect && (
            <form
              onSubmit={handleQuickConnect}
              className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-3"
            >
              <p className="text-xs font-semibold text-[#0F3460]">
                Connecter un compte officiel OSEF-RDC (vérifié en direct côté serveur)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={newPlatform}
                  onChange={(e) => setNewPlatform(e.target.value as SocialPlatform)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="facebook">Facebook Page</option>
                  <option value="instagram">Instagram Business</option>
                  <option value="linkedin">LinkedIn Organisation</option>
                  <option value="twitter">X / Twitter</option>
                  <option value="webhook">Webhook Make / Zapier</option>
                </select>
                <input
                  type="text"
                  required
                  placeholder="Nom officiel (ex. Page OSEF-RDC)"
                  value={newAccountName}
                  onChange={(e) => setNewAccountName(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder={
                    newPlatform === 'webhook'
                      ? 'https://hook...'
                      : newPlatform === 'linkedin'
                        ? 'urn:li:organization:...'
                        : 'ID Page / Compte'
                  }
                  value={newExternalId}
                  onChange={(e) => setNewExternalId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                {newPlatform !== 'webhook' && (
                  <input
                    type="password"
                    required
                    placeholder="Jeton d'accès API"
                    value={newAccessToken}
                    onChange={(e) => setNewAccessToken(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                )}
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={connectingAccount}
                  className="rounded-lg bg-[#0F3460] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A2545] cursor-pointer"
                >
                  {connectingAccount ? 'Vérification API...' : 'Vérifier & Connecter'}
                </button>
              </div>
            </form>
          )}

          {/* Post Message & Copy */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="social-copy" className="text-xs font-semibold text-[#0F3460]">
                Texte de publication envoyé aux réseaux
              </label>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F3460] border border-slate-300 rounded-md px-2.5 py-1 hover:bg-slate-50 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#1B6B4A]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copié' : 'Copier le texte'}
              </button>
            </div>
            <textarea
              id="social-copy"
              rows={5}
              value={postCopy}
              onChange={(e) => setPostCopy(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-xs text-slate-800 leading-relaxed focus:border-[#0F3460] focus:outline-none"
            />
            <p className="text-xs text-slate-500 font-mono truncate">
              Lien public : {articleUrl}
            </p>
          </div>

          {/* Article Dispatch Traceability History */}
          {article.socialDispatches && article.socialDispatches.length > 0 && (
            <div className="border-t border-slate-200 pt-4 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Traçabilité des diffusions de cet article
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-600">
                {article.socialDispatches.slice(0, 8).map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <SocialPlatformIcon platform={d.platform} className="w-3.5 h-3.5" />
                      <strong className="text-[#0F3460]">{d.accountName || d.platform}</strong>
                      <span>· {d.status === 'echec' ? 'Échec' : 'Publié'}</span>
                      {d.dispatchedByName && <span>par {d.dispatchedByName}</span>}
                    </span>
                    <span className="flex items-center gap-2 font-mono tabular-nums text-slate-500">
                      {d.dispatchedAt.slice(0, 16).replace('T', ' ')}
                      {d.postUrl && (
                        <a
                          href={d.postUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#0F3460] font-sans font-semibold hover:underline inline-flex items-center gap-0.5"
                        >
                          Voir <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
