import { useEffect, useState, type FormEvent } from 'react';
import {
  CalendarClock,
  Check,
  Clock,
  Download,
  Eye,
  FolderOpen,
  LayoutGrid,
  Mail,
  Newspaper,
  Plus,
  Repeat,
  Send,
  Settings,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { SafeImage } from '../../components/SafeImage';
import type {
  ArticleItem,
  IntegrationConnectorStatus,
  NewsletterCampaign,
  NewsletterSubscriber,
  NewsletterTemplateStyle,
  SiteSettings,
  UserRole,
} from '../../types/osef';
import { MediaPickerModal } from './MediaPickerModal';

interface NewsletterStudioPanelProps {
  campaigns: NewsletterCampaign[];
  subscribers: NewsletterSubscriber[];
  articles: ArticleItem[];
  settings: SiteSettings;
  connectorStatus?: IntegrationConnectorStatus;
  userRole: UserRole;
  adminFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onUploadFile: (file: File) => Promise<string | null>;
  onRefresh: () => Promise<void>;
  notify: (msg: string, isError?: boolean) => void;
}

function toDatetimeLocalValue(iso?: string): string {
  if (!iso) {
    // Default suggestion: next Friday at 09:00 local time
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    d.setHours(9, 0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function NewsletterStudioPanel({
  campaigns,
  subscribers,
  articles,
  settings,
  connectorStatus,
  userRole,
  adminFetch,
  onUploadFile,
  onRefresh,
  notify,
}: NewsletterStudioPanelProps) {
  const [selectedId, setSelectedId] = useState<string>(campaigns[0]?.id || 'new');
  const [templateStyle, setTemplateStyle] = useState<NewsletterTemplateStyle>(
    campaigns[0]?.templateStyle || 'journal_hebdo',
  );
  const [editionLabel, setEditionLabel] = useState('Le Journal Hebdomadaire · OSEF-RDC');
  const [subject, setSubject] = useState('');
  const [preheader, setPreheader] = useState('');
  const [heroImageUrl, setHeroImageUrl] = useState('');
  const [greeting, setGreeting] = useState('Chers partenaires, membres et amis d’OSEF-RDC,');
  const [introText, setIntroText] = useState('');
  const [mainTitle, setMainTitle] = useState('');
  const [mainBody, setMainBody] = useState('');
  const [featuredArticleIds, setFeaturedArticleIds] = useState<string[]>([]);
  const [ctaLabel, setCtaLabel] = useState('Découvrir toutes nos réalisations');
  const [ctaUrl, setCtaUrl] = useState('/publications');
  const [footerNote, setFooterNote] = useState(`${settings.acronym} — ${settings.slogan}`);

  // Scheduling state
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduledLocal, setScheduledLocal] = useState(toDatetimeLocalValue());
  const [weeklyRecurrence, setWeeklyRecurrence] = useState<'aucune' | 'hebdomadaire'>('aucune');
  const [lastScheduleError, setLastScheduleError] = useState<string | undefined>(undefined);

  const [loadingDigest, setLoadingDigest] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirmMassSend, setConfirmMassSend] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [showPreviewMobile, setShowPreviewMobile] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  // Email delivery setup (SMTP / Resend)
  const [showEmailSetup, setShowEmailSetup] = useState(false);
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpUser, setSmtpUser] = useState(settings.email || '');
  const [smtpPass, setSmtpPass] = useState('');
  const [smtpFrom, setSmtpFrom] = useState(settings.email || '');
  const [resendApiKey, setResendApiKey] = useState('');
  const [savingEmailConfig, setSavingEmailConfig] = useState(false);

  const isAdmin = userRole === 'super_admin' || userRole === 'admin';
  const emailReady = Boolean(connectorStatus?.smtpConfigured || connectorStatus?.resendConfigured);
  const activeSubscribersCount = subscribers.filter((s) => s.status === 'actif').length;

  useEffect(() => {
    const camp = campaigns.find((c) => c.id === selectedId);
    if (camp) {
      setTemplateStyle(camp.templateStyle || 'journal_hebdo');
      setEditionLabel(camp.editionLabel);
      setSubject(camp.subject);
      setPreheader(camp.preheader);
      setHeroImageUrl(camp.heroImageUrl);
      setGreeting(camp.greeting);
      setIntroText(camp.introText);
      setMainTitle(camp.mainTitle);
      setMainBody(camp.mainBody);
      setFeaturedArticleIds(camp.featuredArticleIds || []);
      setCtaLabel(camp.ctaLabel);
      setCtaUrl(camp.ctaUrl);
      setFooterNote(camp.footerNote);
      setScheduleEnabled(camp.status === 'programme');
      setScheduledLocal(toDatetimeLocalValue(camp.scheduledFor));
      setWeeklyRecurrence(camp.weeklyRecurrence || 'aucune');
      setLastScheduleError(camp.lastScheduleError);
    }
  }, [selectedId, campaigns]);

  const startNewCampaign = (style: NewsletterTemplateStyle = 'journal_hebdo') => {
    setSelectedId('new');
    setTemplateStyle(style);
    setEditionLabel(
      style === 'magazine_alterne'
        ? `OSEF & VOUS · ${new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}`
        : `Le Journal Hebdomadaire · ${new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}`,
    );
    setSubject('');
    setPreheader('');
    setHeroImageUrl('/src/assets/images/osef-official/sensibilisation-communautaire.jpg');
    setGreeting('Chers partenaires, membres et sympathisants d’OSEF-RDC,');
    setIntroText('');
    setMainTitle('');
    setMainBody('');
    setFeaturedArticleIds(articles.filter((a) => a.published).slice(0, 3).map((a) => a.id));
    setCtaLabel('Consulter nos publications');
    setCtaUrl('/publications');
    setFooterNote(`${settings.orgName} (${settings.acronym}) — ${settings.slogan}`);
    setScheduleEnabled(false);
    setScheduledLocal(toDatetimeLocalValue());
    setWeeklyRecurrence('aucune');
    setLastScheduleError(undefined);
    setConfirmMassSend(false);
  };

  const handleGenerateWeeklyDigest = async () => {
    setLoadingDigest(true);
    try {
      const res = await adminFetch('/api/admin/newsletter/weekly-digest');
      if (!res.ok) {
        notify('Impossible de générer le résumé de la semaine.', true);
        return;
      }
      const data = (await res.json()) as {
        articlesCount: number;
        featuredArticleIds: string[];
        heroImageUrl: string;
        editionLabel: string;
        subject: string;
        mainTitle: string;
        introText: string;
        mainBody: string;
      };
      setEditionLabel(data.editionLabel);
      setSubject(data.subject);
      setMainTitle(data.mainTitle);
      setIntroText(data.introText);
      setMainBody(data.mainBody);
      if (data.heroImageUrl) setHeroImageUrl(data.heroImageUrl);
      if (data.featuredArticleIds?.length) setFeaturedArticleIds(data.featuredArticleIds);
      notify(
        data.articlesCount > 0
          ? `Résumé hebdomadaire généré à partir de ${data.articlesCount} publication(s) de la semaine.`
          : 'Résumé pré-rempli avec vos publications les plus récentes.',
      );
    } finally {
      setLoadingDigest(false);
    }
  };

  const toggleArticle = (artId: string) => {
    setFeaturedArticleIds((prev) =>
      prev.includes(artId) ? prev.filter((id) => id !== artId) : [...prev, artId].slice(0, 4),
    );
  };

  const saveCampaign = async (overrideSchedule?: boolean): Promise<string | null> => {
    if (subject.trim().length < 3) {
      notify("Renseignez d'abord l'objet de la newsletter (3 caractères minimum).", true);
      return null;
    }
    const wantScheduled = overrideSchedule !== undefined ? overrideSchedule : scheduleEnabled;
    if (wantScheduled && !scheduledLocal) {
      notify('Indiquez la date et l’heure d’envoi programmé.', true);
      return null;
    }

    setSaving(true);
    try {
      const payload = {
        templateStyle,
        editionLabel,
        subject,
        preheader,
        heroImageUrl,
        greeting,
        introText,
        mainTitle,
        mainBody,
        featuredArticleIds,
        ctaLabel,
        ctaUrl,
        footerNote,
        status: wantScheduled ? 'programme' : 'brouillon',
        scheduledFor: wantScheduled ? new Date(scheduledLocal).toISOString() : undefined,
        weeklyRecurrence: wantScheduled ? weeklyRecurrence : 'aucune',
      };

      if (selectedId === 'new') {
        const res = await adminFetch('/api/admin/newsletter/campaigns', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        const json = (await res.json()) as { campaign?: NewsletterCampaign; error?: string };
        if (!res.ok || !json.campaign) {
          notify(json.error || "Erreur lors de l'enregistrement.", true);
          return null;
        }
        setSelectedId(json.campaign.id);
        notify(
          wantScheduled
            ? 'Newsletter programmée enregistrée avec succès.'
            : 'Modèle de newsletter enregistré.',
        );
        await onRefresh();
        return json.campaign.id;
      }

      const res = await adminFetch(`/api/admin/newsletter/campaigns/${selectedId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify(json.error || 'Erreur lors de la mise à jour.', true);
        return null;
      }
      notify(
        wantScheduled
          ? 'Programmation de la newsletter mise à jour.'
          : 'Modifications de la newsletter enregistrées.',
      );
      await onRefresh();
      return selectedId;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveForm = async (e: FormEvent) => {
    e.preventDefault();
    await saveCampaign();
  };

  const handleSendCampaign = async (targetTestEmail?: string) => {
    const campId = await saveCampaign(false);
    if (!campId) return;

    setSending(true);
    try {
      const res = await adminFetch(`/api/admin/newsletter/campaigns/${campId}/send`, {
        method: 'POST',
        body: JSON.stringify(targetTestEmail ? { testEmail: targetTestEmail } : {}),
      });
      const json = (await res.json()) as {
        error?: string;
        sentCount?: number;
        failedCount?: number;
        mode?: string;
      };
      if (!res.ok) {
        notify(json.error || "Échec de l'envoi.", true);
        if (!emailReady) setShowEmailSetup(true);
        return;
      }
      if (json.mode === 'test') {
        notify(`Aperçu test envoyé avec succès à ${targetTestEmail}.`);
      } else {
        notify(
          `Newsletter envoyée à ${json.sentCount || 0} abonné(s)${
            json.failedCount ? ` (${json.failedCount} échec(s))` : ''
          }.`,
        );
      }
      setConfirmMassSend(false);
      await onRefresh();
    } finally {
      setSending(false);
    }
  };

  const handleSaveEmailConfig = async (e: FormEvent) => {
    e.preventDefault();
    setSavingEmailConfig(true);
    try {
      const res = await adminFetch('/api/admin/integrations', {
        method: 'PUT',
        body: JSON.stringify({
          smtpHost,
          smtpPort: Number(smtpPort) || 587,
          smtpSecure: Number(smtpPort) === 465,
          smtpUser,
          smtpPass,
          smtpFrom,
          resendApiKey,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify(json.error || 'Impossible de sauvegarder la configuration email.', true);
        return;
      }
      setSmtpPass('');
      setResendApiKey('');
      setShowEmailSetup(false);
      notify("Service d'envoi email configuré sur le serveur.");
      await onRefresh();
    } finally {
      setSavingEmailConfig(false);
    }
  };

  const exportSubscribersCsv = () => {
    const header = 'Email,Nom,Statut,Date inscription\n';
    const rows = subscribers
      .map(
        (s) =>
          `"${s.email.replace(/"/g, '""')}","${(s.fullName || '').replace(/"/g, '""')}","${s.status}","${s.subscribedAt}"`,
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `osef-rdc-abonnes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const featuredArticles = featuredArticleIds
    .map((id) => articles.find((a) => a.id === id))
    .filter((a): a is ArticleItem => Boolean(a));

  const todayFormatted = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-6">
      {/* Top Status & Campaigns Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
              Studio Newsletter OSEF-RDC (Hebdomadaire &amp; Programmée)
            </h2>
            <span
              className={`rounded-md px-2.5 py-0.5 text-[11px] font-semibold ${
                emailReady
                  ? 'bg-[#E8F3EE] text-[#1B6B4A]'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {emailReady
                ? `Envoi Email actif (${connectorStatus?.smtpHostHint || 'Resend'})`
                : 'Envoi Email à configurer'}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Choisissez votre mise en page (Journal Hebdomadaire ou Magazine Alterné), générez le résumé de la semaine en 1 clic et programmez vos envois aux{' '}
            <strong className="text-[#0F3460] tabular-nums">{activeSubscribersCount}</strong>{' '}
            abonné(s) actif(s).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loadingDigest}
            onClick={() => void handleGenerateWeeklyDigest()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B6B4A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#15573C] cursor-pointer disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {loadingDigest ? 'Génération...' : 'Résumé de la semaine (1 clic)'}
          </button>
          <button
            type="button"
            onClick={() => startNewCampaign('journal_hebdo')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F3460] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0A2545] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Nouveau bulletin
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowEmailSetup((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F3460] hover:bg-slate-50 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              Configurer l’envoi Email
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Email SMTP / Resend Config */}
      {showEmailSetup && isAdmin && (
        <form
          onSubmit={handleSaveEmailConfig}
          className="bg-[#F8FAFC] border border-[#0F3460]/20 rounded-xl p-6 space-y-4"
        >
          <div>
            <h3 className="font-serif text-base font-semibold text-[#0F3460]">
              Configuration du serveur d’envoi (SMTP Gmail / cPanel ou Resend)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Les identifiants sont enregistrés de façon sécurisée sur le serveur et ne sont jamais réaffichés dans le navigateur. Pour Gmail, utilisez un « Mot de passe d’application ».
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Serveur SMTP</label>
              <input
                type="text"
                placeholder="smtp.gmail.com"
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Port SMTP</label>
              <input
                type="number"
                placeholder="587"
                value={smtpPort}
                onChange={(e) => setSmtpPort(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Email expéditeur (From)</label>
              <input
                type="email"
                placeholder="osefbukavu.rdc18@gmail.com"
                value={smtpFrom}
                onChange={(e) => setSmtpFrom(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Identifiant SMTP</label>
              <input
                type="text"
                placeholder="osefbukavu.rdc18@gmail.com"
                value={smtpUser}
                onChange={(e) => setSmtpUser(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Mot de passe / Clé d’application SMTP
              </label>
              <input
                type="password"
                placeholder={connectorStatus?.smtpConfigured ? '•••••••• (déjà enregistré)' : 'Mot de passe application'}
                value={smtpPass}
                onChange={(e) => setSmtpPass(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Ou clé API Resend (facultatif)
              </label>
              <input
                type="password"
                placeholder={connectorStatus?.resendConfigured ? '•••••••• (clé enregistrée)' : 're_...'}
                value={resendApiKey}
                onChange={(e) => setResendApiKey(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowEmailSetup(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 cursor-pointer"
            >
              Fermer
            </button>
            <button
              type="submit"
              disabled={savingEmailConfig}
              className="rounded-lg bg-[#1B6B4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#15573C] cursor-pointer"
            >
              {savingEmailConfig ? 'Enregistrement...' : 'Enregistrer la config Email'}
            </button>
          </div>
        </form>
      )}

      {/* Campaign Selector Strip */}
      {campaigns.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {campaigns.map((camp) => (
            <button
              key={camp.id}
              type="button"
              onClick={() => {
                setSelectedId(camp.id);
                setConfirmMassSend(false);
              }}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                selectedId === camp.id
                  ? 'bg-[#0F3460] text-white border-[#0F3460]'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-[#0F3460]/40'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span className="max-w-[200px] truncate">{camp.editionLabel || camp.subject}</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded ${
                  camp.status === 'envoye'
                    ? selectedId === camp.id
                      ? 'bg-emerald-500/25 text-emerald-100'
                      : 'bg-emerald-50 text-emerald-700'
                    : camp.status === 'programme'
                      ? 'bg-amber-100 text-amber-800'
                      : selectedId === camp.id
                        ? 'bg-white/15 text-amber-200'
                        : 'bg-slate-100 text-slate-500'
                }`}
              >
                {camp.status === 'envoye'
                  ? `Envoyé (${camp.sentCount})`
                  : camp.status === 'programme'
                    ? 'Programmé'
                    : 'Brouillon'}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Composer + Live Template Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveForm}
          className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-serif text-base font-semibold text-[#0F3460] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#D97706]" />
              Compléter le modèle de Newsletter
            </h3>
            <button
              type="button"
              onClick={() => setShowPreviewMobile((v) => !v)}
              className="xl:hidden inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-[#0F3460] cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              {showPreviewMobile ? 'Masquer aperçu' : 'Aperçu modèle'}
            </button>
          </div>

          {lastScheduleError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              Dernier envoi programmé non abouti : {lastScheduleError}
            </div>
          )}

          {/* Template Model Picker */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-600">
              Modèle de présentation (inspiré de vos deux formats) :
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                {
                  id: 'journal_hebdo' as const,
                  title: 'Journal Hebdo',
                  desc: 'Format gazette 2 colonnes (résumé semaine)',
                  icon: Newspaper,
                },
                {
                  id: 'magazine_alterne' as const,
                  title: 'Magazine Alterné',
                  desc: 'Blocs photo/texte alternés (idéal mobile)',
                  icon: LayoutGrid,
                },
                {
                  id: 'classique_osef' as const,
                  title: 'Classique OSEF',
                  desc: 'Lettre institutionnelle standard',
                  icon: Mail,
                },
              ].map((tpl) => {
                const Icon = tpl.icon;
                const active = templateStyle === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setTemplateStyle(tpl.id)}
                    className={`text-left rounded-lg border p-2.5 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#1B6B4A] bg-[#E8F3EE]/60'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F3460]">
                      <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#1B6B4A]' : 'text-slate-500'}`} />
                      <span>{tpl.title}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-snug">{tpl.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Libellé d’édition
              </label>
              <input
                type="text"
                value={editionLabel}
                onChange={(e) => setEditionLabel(e.target.value)}
                placeholder="Ex. Résumé semaine · N° 01"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Objet de l’email *
              </label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Ex. Nos actions de la semaine au Kivu"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Image principale du bulletin (format optimisé)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="URL image ou importer →"
                value={heroImageUrl}
                onChange={(e) => setHeroImageUrl(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-medium text-[#0F3460] hover:bg-slate-50 cursor-pointer shrink-0"
              >
                <FolderOpen className="w-3.5 h-3.5" />
              </button>
              <label className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                Photo
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const url = await onUploadFile(f);
                      if (url) setHeroImageUrl(url);
                    }
                  }}
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Formule d’accueil</label>
              <input
                type="text"
                value={greeting}
                onChange={(e) => setGreeting(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Titre principal</label>
              <input
                type="text"
                value={mainTitle}
                onChange={(e) => setMainTitle(e.target.value)}
                placeholder="Ex. Bilan hebdomadaire de terrain"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Mot d’introduction</label>
            <textarea
              rows={2}
              value={introText}
              onChange={(e) => setIntroText(e.target.value)}
              placeholder="Résumé introductif adressé à vos abonnés..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Corps du message / Résumé détaillé de la semaine
            </label>
            <textarea
              rows={4}
              value={mainBody}
              onChange={(e) => setMainBody(e.target.value)}
              placeholder="Rédigez ici le contenu principal de votre newsletter..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {/* Attach Publications from Website */}
          {articles.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-xs font-medium text-slate-600">
                Publications du site à intégrer automatiquement dans le modèle (max 4) :
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto p-2 border border-slate-200 rounded-lg bg-[#F8FAFC]">
                {articles.filter((a) => a.published).map((art) => {
                  const checked = featuredArticleIds.includes(art.id);
                  return (
                    <label
                      key={art.id}
                      className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleArticle(art.id)}
                        className="mt-0.5 rounded border-slate-300 text-[#0F3460]"
                      />
                      <span className="line-clamp-2">{art.title}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Bouton d’action</label>
              <input
                type="text"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Lien du bouton</label>
              <input
                type="text"
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Scheduling Box (Newsletter programmée) */}
          <div className="rounded-xl border border-[#0F3460]/20 bg-[#F8FAFC] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F3460] cursor-pointer">
                <input
                  type="checkbox"
                  checked={scheduleEnabled}
                  onChange={(e) => setScheduleEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                <CalendarClock className="w-4 h-4 text-[#1B6B4A]" />
                <span>Programmer l’envoi automatique (Newsletter programmée)</span>
              </label>
              {scheduleEnabled && (
                <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                  <Clock className="w-3 h-3" />
                  Planifié
                </span>
              )}
            </div>

            {scheduleEnabled && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Date et heure d’envoi *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={scheduledLocal}
                    onChange={(e) => setScheduledLocal(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Fréquence d’envoi
                  </label>
                  <select
                    value={weeklyRecurrence}
                    onChange={(e) =>
                      setWeeklyRecurrence(e.target.value as 'aucune' | 'hebdomadaire')
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value="aucune">Envoi unique à cette date</option>
                    <option value="hebdomadaire">Répéter automatiquement chaque semaine</option>
                  </select>
                </div>
              </div>
            )}
            {scheduleEnabled && weeklyRecurrence === 'hebdomadaire' && (
              <p className="text-[11px] text-[#1B6B4A] flex items-center gap-1.5">
                <Repeat className="w-3.5 h-3.5 shrink-0" />
                Après chaque envoi réussi, la prochaine diffusion est automatiquement replanifiée à +7 jours.
              </p>
            )}
          </div>

          {/* Save & Send Controls */}
          <div className="pt-2 border-t border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F3460] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A2545] cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {saving
                  ? 'Enregistrement...'
                  : scheduleEnabled
                    ? 'Enregistrer & programmer l’envoi'
                    : 'Enregistrer le brouillon'}
              </button>

              {selectedId !== 'new' && (
                <button
                  type="button"
                  onClick={async () => {
                    await adminFetch(`/api/admin/newsletter/campaigns/${selectedId}`, {
                      method: 'DELETE',
                    });
                    startNewCampaign('journal_hebdo');
                    notify('Modèle supprimé.');
                    await onRefresh();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Supprimer
                </button>
              )}
            </div>

            {/* Test Send + Mass Send */}
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-3.5 space-y-3">
              <div className="flex flex-wrap gap-2">
                <input
                  type="email"
                  placeholder="Email pour recevoir un essai avant envoi..."
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={sending || !testEmail.trim()}
                  onClick={() => void handleSendCampaign(testEmail.trim())}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#0F3460] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F3460] hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3 h-3" />
                  Envoyer un test
                </button>
              </div>

              {!confirmMassSend ? (
                <button
                  type="button"
                  disabled={sending || activeSubscribersCount === 0}
                  onClick={() => setConfirmMassSend(true)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B6B4A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#15573C] cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  Envoyer maintenant aux {activeSubscribersCount} abonné(s) actif(s)
                </button>
              ) : (
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-amber-900">
                    Confirmer l’envoi immédiat à {activeSubscribersCount} abonné(s) ?
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmMassSend(false)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => void handleSendCampaign()}
                      className="rounded-md bg-[#1B6B4A] px-3 py-1 text-xs font-semibold text-white cursor-pointer"
                    >
                      {sending ? 'Envoi en cours...' : 'Confirmer et envoyer'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </form>

        {/* Live Template Preview Panel */}
        <div
          className={`xl:col-span-6 ${
            showPreviewMobile ? 'block' : 'hidden xl:block'
          } bg-slate-100 border border-slate-200 rounded-xl p-4 sm:p-6`}
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Aperçu en direct ({templateStyle === 'journal_hebdo' ? 'Modèle Journal Hebdo' : templateStyle === 'magazine_alterne' ? 'Modèle Magazine Alterné' : 'Modèle Classique OSEF'})
            </p>
            {scheduleEnabled && scheduledLocal && (
              <span className="text-[11px] font-medium text-[#0F3460] bg-white border border-slate-200 rounded px-2 py-0.5">
                Envoi prévu : {scheduledLocal.replace('T', ' ')}
              </span>
            )}
          </div>

          {/* PREVIEW 1: JOURNAL HEBDOMADAIRE (Newspaper inspired) */}
          {templateStyle === 'journal_hebdo' && (
            <div className="bg-white border border-slate-300 shadow-sm max-w-[580px] mx-auto overflow-hidden">
              <div className="border-t-4 border-[#0F3460] px-5 pt-4 pb-3 text-center">
                <div className="inline-flex items-center gap-2">
                  {settings.logoUrl && (
                    <SafeImage
                      src={settings.logoUrl}
                      alt={settings.acronym}
                      className="h-8 w-8 object-contain"
                      fallbackTitle={settings.acronym}
                    />
                  )}
                  <span className="font-serif text-2xl font-extrabold tracking-wider text-[#0F3460]">
                    LE JOURNAL <span className="text-[#1B6B4A]">{settings.acronym}</span>
                  </span>
                </div>
              </div>
              <div className="bg-[#1B6B4A] text-white text-[10px] font-semibold py-1.5 px-3 text-center tracking-wide">
                • Protection Enfant &nbsp;&nbsp;• Droits des Femmes &nbsp;&nbsp;• Gouvernance &nbsp;&nbsp;• Terrain
              </div>
              <div className="bg-slate-50 border-b-2 border-[#0F3460] px-4 py-1.5 flex items-center justify-between text-[10px]">
                <span className="bg-[#0F3460] text-white font-bold px-2 py-0.5">
                  {todayFormatted.toUpperCase()}
                </span>
                <span className="text-slate-600 font-semibold hidden sm:inline">osef-rdc.org</span>
                <span className="font-bold text-[#0F3460] truncate max-w-[180px]">
                  {editionLabel || 'Édition Hebdomadaire'}
                </span>
              </div>

              <div className="p-5 space-y-4">
                <div className="border-b border-slate-300 pb-3">
                  <h4 className="font-serif text-xl font-bold text-[#0F3460] uppercase leading-tight">
                    {mainTitle || subject || 'Résumé hebdomadaire de nos actions'}
                  </h4>
                  {introText && (
                    <p className="font-serif italic text-xs text-slate-600 mt-1.5">
                      « {introText} »
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-7 sm:border-r sm:border-slate-300 sm:pr-4 space-y-2.5">
                    {heroImageUrl && (
                      <SafeImage
                        src={heroImageUrl}
                        alt="Une"
                        className="w-full h-40 object-cover"
                        fallbackTitle="Photo principale"
                      />
                    )}
                    <p className="text-[11px] italic text-slate-500">{greeting}</p>
                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                      {mainBody || 'Le résumé principal de la semaine s’affichera ici.'}
                    </p>
                  </div>

                  <div className="sm:col-span-5 space-y-3">
                    <p className="font-serif text-xs font-bold text-[#0F3460] border-b-2 border-[#D97706] pb-1 uppercase">
                      À la une cette semaine
                    </p>
                    {featuredArticles.slice(0, 2).map((art) => (
                      <div key={art.id} className="border-b border-slate-200 pb-2.5 space-y-1">
                        {art.coverImageUrl && (
                          <SafeImage
                            src={art.coverImageUrl}
                            alt={art.title}
                            className="w-full h-20 object-cover border-l-4 border-[#1B6B4A]"
                            fallbackTitle={art.title}
                          />
                        )}
                        <p className="font-serif text-xs font-bold text-[#0F3460] leading-snug">
                          {art.title}
                        </p>
                        {art.excerpt && (
                          <p className="text-[11px] text-slate-600 line-clamp-2">{art.excerpt}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {ctaLabel && (
                  <div className="text-center pt-2">
                    <span className="inline-block rounded bg-[#0F3460] px-4 py-2 text-xs font-bold text-white">
                      {ctaLabel}
                    </span>
                  </div>
                )}
              </div>

              <div className="bg-[#071324] px-5 py-4 text-[10px] text-slate-400 space-y-1">
                <p className="font-semibold text-slate-200">{footerNote || settings.orgName}</p>
                <p>
                  {settings.headquarters} · {settings.email}
                </p>
                <p className="text-[#F5B82E] underline">Se désinscrire de cette lettre d’information</p>
              </div>
            </div>
          )}

          {/* PREVIEW 2: MAGAZINE ALTERNÉ (Darty & Vous inspired) */}
          {templateStyle === 'magazine_alterne' && (
            <div className="bg-white border border-slate-200 shadow-sm max-w-[560px] mx-auto overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between text-[10px] font-semibold text-[#0F3460]">
                <div className="flex items-center gap-1.5">
                  {settings.logoUrl && (
                    <SafeImage
                      src={settings.logoUrl}
                      alt={settings.acronym}
                      className="h-6 w-6 object-contain"
                      fallbackTitle={settings.acronym}
                    />
                  )}
                  <span className="font-bold">{settings.acronym}</span>
                </div>
                <div className="flex gap-2 text-slate-600">
                  <span>Domaines</span> | <span>Projets</span> | <span className="text-[#1B6B4A]">Soutenir</span>
                </div>
              </div>

              <div className="px-5 py-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xl font-extrabold tracking-tight text-[#0F3460]">
                    {settings.acronym} <span className="text-[#1B6B4A]">&amp;</span> VOUS
                  </p>
                  <p className="text-[11px] text-slate-500 border-t-2 border-[#1B6B4A] pt-0.5 inline-block">
                    {editionLabel || 'La Lettre Hebdomadaire'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-slate-500 font-medium">Édition du</p>
                  <p className="text-[11px] font-bold text-[#1B6B4A]">{todayFormatted}</p>
                </div>
              </div>

              {heroImageUrl && (
                <SafeImage
                  src={heroImageUrl}
                  alt="Bannière"
                  className="w-full h-44 object-cover"
                  fallbackTitle="Bannière"
                />
              )}

              <div className="p-5 space-y-2.5">
                <h4 className="text-base font-bold text-[#0F3460]">
                  {mainTitle || subject || 'Comment nos programmes agissent cette semaine ?'}
                </h4>
                <p className="text-xs font-semibold text-[#1B6B4A]">{greeting}</p>
                {introText && <p className="text-xs text-slate-600 leading-relaxed">{introText}</p>}
                {ctaLabel && (
                  <div className="pt-1">
                    <span className="inline-block rounded bg-[#0F3460] px-4 py-2 text-xs font-bold text-white">
                      {ctaLabel}
                    </span>
                  </div>
                )}
              </div>

              <div className="bg-slate-50 p-4 space-y-3">
                {featuredArticles.map((art, idx) => (
                  <div
                    key={art.id}
                    className="grid grid-cols-1 sm:grid-cols-2 bg-white border border-slate-200 overflow-hidden"
                  >
                    <div className={idx % 2 === 1 ? 'sm:order-2' : ''}>
                      {art.coverImageUrl ? (
                        <SafeImage
                          src={art.coverImageUrl}
                          alt={art.title}
                          className="w-full h-36 object-cover"
                          fallbackTitle={art.title}
                        />
                      ) : (
                        <div className="w-full h-36 bg-slate-200" />
                      )}
                    </div>
                    <div className="p-3.5 flex flex-col justify-center space-y-1.5">
                      <span
                        className={`text-[10px] font-bold ${
                          idx % 2 === 0 ? 'text-[#D97706]' : 'text-[#1B6B4A]'
                        }`}
                      >
                        #ActualitéTerrain
                      </span>
                      <p className="text-xs font-bold text-[#0F3460] leading-snug">{art.title}</p>
                      {art.excerpt && (
                        <p className="text-[11px] text-slate-600 line-clamp-2">{art.excerpt}</p>
                      )}
                      <div>
                        <span className="inline-block rounded bg-[#1B6B4A] px-2.5 py-1 text-[10px] font-bold text-white">
                          Lire l’article
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-[#071324] px-5 py-4 text-[10px] text-slate-400 space-y-1">
                <p className="font-semibold text-slate-200">{footerNote || settings.orgName}</p>
                <p>
                  {settings.headquarters} · {settings.email}
                </p>
                <p className="text-[#F5B82E] underline">Se désinscrire de cette lettre d’information</p>
              </div>
            </div>
          )}

          {/* PREVIEW 3: CLASSIQUE OSEF */}
          {templateStyle === 'classique_osef' && (
            <div className="bg-white rounded-xl overflow-hidden border border-slate-200 shadow-sm max-w-[560px] mx-auto">
              <div className="bg-[#0A192F] px-6 py-5 text-white space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {settings.logoUrl && (
                      <SafeImage
                        src={settings.logoUrl}
                        alt={settings.acronym}
                        className="h-9 w-9 rounded-md object-contain bg-white p-0.5"
                        fallbackTitle={settings.acronym}
                      />
                    )}
                    <span className="font-serif font-bold tracking-wide text-base">
                      {settings.acronym}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-[#F5B82E]">
                    {editionLabel || 'Bulletin OSEF-RDC'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300">
                  {settings.orgName} — {settings.slogan}
                </p>
              </div>

              {heroImageUrl && (
                <div className="bg-slate-900/5 border-b border-slate-100">
                  <SafeImage
                    src={heroImageUrl}
                    alt="Bannière newsletter"
                    className="w-full max-h-56 object-contain mx-auto"
                    fallbackTitle="Bannière"
                  />
                </div>
              )}

              <div className="p-6 space-y-4">
                <p className="text-xs font-semibold text-[#0F3460]">{greeting}</p>
                {introText && (
                  <p className="text-xs text-slate-600 leading-relaxed">{introText}</p>
                )}
                {mainTitle && (
                  <h4 className="font-serif text-lg font-semibold text-[#0F3460]">{mainTitle}</h4>
                )}
                {mainBody && (
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                    {mainBody}
                  </p>
                )}

                {featuredArticles.length > 0 && (
                  <div className="pt-3 border-t border-slate-200 space-y-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#1B6B4A]">
                      À lire sur notre plateforme
                    </p>
                    {featuredArticles.map((art) => (
                      <div
                        key={art.id}
                        className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 space-y-1"
                      >
                        <p className="text-[10px] text-slate-400 tabular-nums">{art.publishedAt}</p>
                        <p className="text-xs font-semibold text-[#0F3460]">{art.title}</p>
                        {art.excerpt && (
                          <p className="text-[11px] text-slate-600 line-clamp-2">{art.excerpt}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {ctaLabel && (
                  <div className="pt-3 text-center">
                    <span className="inline-block rounded-lg bg-[#F5B82E] px-5 py-2.5 text-xs font-bold text-[#081526]">
                      {ctaLabel}
                    </span>
                  </div>
                )}
              </div>

              <div className="bg-[#071324] px-6 py-4 text-[11px] text-slate-400 space-y-1">
                <p className="font-semibold text-slate-200">{footerNote || settings.orgName}</p>
                <p>
                  {settings.headquarters} · {settings.email}
                </p>
                <p className="text-[#F5B82E] underline pt-1">
                  Se désinscrire de cette lettre d’information
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Subscribers List Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-serif text-lg font-semibold text-[#0F3460]">
            Abonnés à la newsletter ({subscribers.length})
          </h3>
          <button
            type="button"
            onClick={exportSubscribersCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#0F3460] hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exporter CSV
          </button>
        </div>
        {subscribers.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">Aucun abonné enregistré pour le moment.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-6 py-3 font-medium">Email</th>
                  <th className="px-6 py-3 font-medium">Nom</th>
                  <th className="px-6 py-3 font-medium">Statut</th>
                  <th className="px-6 py-3 font-medium">Date</th>
                  <th className="px-6 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {subscribers.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50">
                    <td className="px-6 py-3 font-medium text-[#0F3460]">{sub.email}</td>
                    <td className="px-6 py-3 text-slate-600">{sub.fullName || '—'}</td>
                    <td className="px-6 py-3">
                      <span
                        className={
                          sub.status === 'actif' ? 'text-[#1B6B4A] font-medium' : 'text-slate-500'
                        }
                      >
                        {sub.status === 'actif' ? 'Actif' : 'Désinscrit'}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-xs text-slate-500 tabular-nums">
                      {sub.subscribedAt.slice(0, 10)}
                    </td>
                    <td className="px-6 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await adminFetch(`/api/admin/subscribers/${sub.id}`, {
                            method: 'PUT',
                            body: JSON.stringify({
                              status: sub.status === 'actif' ? 'desinscrit' : 'actif',
                            }),
                          });
                          await onRefresh();
                        }}
                        className="text-xs font-medium text-[#0F3460] underline cursor-pointer"
                      >
                        {sub.status === 'actif' ? 'Désinscrire' : 'Réactiver'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminFetch(`/api/admin/subscribers/${sub.id}`, { method: 'DELETE' });
                          await onRefresh();
                        }}
                        className="text-xs text-red-600 hover:underline cursor-pointer"
                      >
                        Supprimer
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pickerOpen && (
        <MediaPickerModal
          title="Choisir une bannière pour la Newsletter"
          selectedUrl={heroImageUrl}
          adminFetch={adminFetch}
          onUploadFile={onUploadFile}
          onSelect={(url) => {
            setHeroImageUrl(url);
            setPickerOpen(false);
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}
