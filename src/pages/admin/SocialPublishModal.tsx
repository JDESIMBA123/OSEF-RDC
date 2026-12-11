import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Send, Share2, X } from 'lucide-react';
import type { ArticleItem } from '../../types/osef';

interface ConnectorsStatus {
  facebookConfigured: boolean;
  linkedinConfigured: boolean;
  webhookConfigured: boolean;
}

interface SocialPublishModalProps {
  article: ArticleItem;
  categoryName: string;
  adminFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  notify: (msg: string, isError?: boolean) => void;
}

export function SocialPublishModal({
  article,
  categoryName,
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
  const [connectors, setConnectors] = useState<ConnectorsStatus | null>(null);
  const [autoPosting, setAutoPosting] = useState(false);

  useEffect(() => {
    let active = true;
    adminFetch('/api/admin/social/connectors')
      .then((res) => (res.ok ? (res.json() as Promise<ConnectorsStatus>) : null))
      .then((data) => {
        if (active && data) setConnectors(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [adminFetch]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(postCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('Copie manuelle requise dans la zone de texte.', true);
    }
  };

  const recordManualShare = async (
    platform: 'facebook' | 'linkedin' | 'twitter' | 'whatsapp',
    shareUrl: string,
  ) => {
    // Open official composer in a new tab via anchor/navigation-safe link behavior
    const link = document.createElement('a');
    link.href = shareUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();

    await adminFetch(`/api/admin/articles/${article.id}/publish-social`, {
      method: 'POST',
      body: JSON.stringify({
        mode: 'manuel',
        platform,
        customMessage: postCopy,
      }),
    });
    await onRefresh();
  };

  const handleAutoPublish = async () => {
    setAutoPosting(true);
    try {
      const res = await adminFetch(`/api/admin/articles/${article.id}/publish-social`, {
        method: 'POST',
        body: JSON.stringify({
          mode: 'auto_api',
          customMessage: postCopy,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        results?: Array<{ platform: string; ok: boolean; detail: string }>;
      };
      if (!res.ok) {
        notify(json.error || 'Aucun connecteur API configuré côté serveur.', true);
        return;
      }
      const successes = (json.results || []).filter((r) => r.ok).map((r) => r.platform);
      const failures = (json.results || []).filter((r) => !r.ok);
      if (successes.length > 0) {
        notify(`Publié automatiquement sur : ${successes.join(', ')}.`);
      }
      if (failures.length > 0) {
        notify(failures.map((f) => `${f.platform}: ${f.detail}`).join(' | '), true);
      }
      await onRefresh();
    } finally {
      setAutoPosting(false);
    }
  };

  const anyConnectorActive = Boolean(
    connectors?.facebookConfigured || connectors?.linkedinConfigured || connectors?.webhookConfigured,
  );

  const shareTargets: Array<{
    id: 'facebook' | 'linkedin' | 'twitter' | 'whatsapp';
    label: string;
    href: string;
  }> = [
    {
      id: 'facebook',
      label: 'Publier sur Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(articleUrl)}&quote=${encodeURIComponent(postCopy)}`,
    },
    {
      id: 'linkedin',
      label: 'Publier sur LinkedIn',
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(articleUrl)}`,
    },
    {
      id: 'twitter',
      label: 'Publier sur X',
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(`${article.title}\n\n${articleUrl}`)}`,
    },
    {
      id: 'whatsapp',
      label: 'Partager sur WhatsApp',
      href: `https://wa.me/?text=${encodeURIComponent(postCopy)}`,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Diffuser l'article sur les réseaux sociaux"
      className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[#1B6B4A]" />
            <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
              Diffuser l’article sur les réseaux sociaux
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

        <div className="p-6 space-y-6">
          {!article.published && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 text-xs text-amber-900">
              Cet article est actuellement en brouillon. Publiez-le sur le site avant de partager son lien public afin que les visiteurs puissent le consulter.
            </div>
          )}

          {/* Canonical link & editable social post text */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="social-copy" className="text-xs font-semibold text-[#0F3460]">
                Texte prêt à publier (incluant le lien officiel de l’article)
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
              rows={7}
              value={postCopy}
              onChange={(e) => setPostCopy(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-xs text-slate-800 leading-relaxed focus:border-[#0F3460] focus:outline-none"
            />
            <p className="text-xs text-slate-500 font-mono truncate">
              Lien public : {articleUrl}
            </p>
          </div>

          {/* 1-Click Direct Publication */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Publication directe en 1 clic sur vos pages
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {shareTargets.map((target) => (
                <button
                  key={target.id}
                  type="button"
                  onClick={() => recordManualShare(target.id, target.href)}
                  className="inline-flex items-center justify-between gap-2 rounded-lg border border-slate-300 bg-[#F8FAFC] px-4 py-2.5 text-xs font-semibold text-[#0F3460] hover:border-[#0F3460] hover:bg-white transition-colors cursor-pointer"
                >
                  <span>{target.label}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Automatic Server-Side Publishing */}
          <div className="border-t border-slate-200 pt-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Diffusion automatique API / Webhook serveur
              </h3>
              {connectors && (
                <span className="text-xs text-slate-600">
                  Facebook API : {connectors.facebookConfigured ? 'Actif' : 'Non configuré'} · LinkedIn API :{' '}
                  {connectors.linkedinConfigured ? 'Actif' : 'Non configuré'} · Webhook :{' '}
                  {connectors.webhookConfigured ? 'Actif' : 'Non configuré'}
                </span>
              )}
            </div>

            {anyConnectorActive ? (
              <button
                type="button"
                disabled={autoPosting || !article.published}
                onClick={handleAutoPublish}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1B6B4A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#15573C] disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {autoPosting
                  ? 'Envoi vers les pages connectées...'
                  : 'Publier automatiquement sur les connecteurs actifs'}
              </button>
            ) : (
              <p className="text-xs text-slate-600 bg-[#F8FAFC] border border-slate-200 rounded-lg p-3.5 leading-relaxed">
                Pour automatiser la republication en arrière-plan dès qu’un article est publié sur le site, ajoutez vos clés de page dans les variables d’environnement serveur (<code className="font-mono">FB_PAGE_ID</code> / <code className="font-mono">FB_PAGE_ACCESS_TOKEN</code>, <code className="font-mono">LINKEDIN_ORG_URN</code> / <code className="font-mono">LINKEDIN_ACCESS_TOKEN</code> ou un webhook Make/Zapier/n8n via <code className="font-mono">SOCIAL_WEBHOOK_URL</code>). En attendant, utilisez les boutons de publication directe en 1 clic ci-dessus.
              </p>
            )}
          </div>

          {/* Dispatch History */}
          {article.socialDispatches && article.socialDispatches.length > 0 && (
            <div className="border-t border-slate-200 pt-4 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Historique de diffusion de cet article
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-600">
                {article.socialDispatches.slice(0, 6).map((d) => (
                  <li key={d.id} className="flex items-center justify-between">
                    <span>
                      {d.platform} ({d.mode === 'auto_api' ? 'Automatique API' : 'Direct'})
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {d.dispatchedAt.slice(0, 16).replace('T', ' ')}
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
