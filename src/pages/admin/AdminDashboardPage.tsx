import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Building2,
  FolderKanban,
  FolderOpen,
  Handshake,
  Images,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  Newspaper,
  Plus,
  Settings,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { SeoHead } from '../../components/SeoHead';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useSiteData } from '../../context/SiteContext';
import type {
  ArticleItem,
  CategoryItem,
  InstitutionalSection,
  InterventionDomain,
  ProjectItem,
  ProjectStatus,
  SiteSettings,
  UserRole,
  ZoneLocality,
} from '../../types/osef';
import {
  MessagesAndNewsletterPanel,
  PartnersPanel,
  UsersPanel,
  type AdminOverviewPayload,
} from './AdminOperationsPanels';
import { MediaManagerPanel } from './MediaManagerPanel';
import { MediaPickerModal } from './MediaPickerModal';
import { SocialPublishModal } from './SocialPublishModal';

type AdminTab =
  | 'dashboard'
  | 'pages'
  | 'articles'
  | 'projects'
  | 'partners'
  | 'media'
  | 'zones'
  | 'messages'
  | 'newsletter'
  | 'users'
  | 'settings'
  | 'erp';

interface FullAdminOverview extends AdminOverviewPayload {
  institutionalSections: InstitutionalSection[];
  domains: InterventionDomain[];
  categories: CategoryItem[];
  articles: ArticleItem[];
}

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const { token, user, logout, adminFetch } = useAdminAuth();
  const { refreshSiteData } = useSiteData();

  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [overview, setOverview] = useState<FullAdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);

  // Forms state for Articles
  const [artTitle, setArtTitle] = useState('');
  const [artCat, setArtCat] = useState('cat-actualites');
  const [artExcerpt, setArtExcerpt] = useState('');
  const [artContent, setArtContent] = useState('');
  const [artCover, setArtCover] = useState('');
  const [artDocId, setArtDocId] = useState('');
  const [artAutoSocial, setArtAutoSocial] = useState(true);
  const [socialModalArticle, setSocialModalArticle] = useState<ArticleItem | null>(null);
  const [newCatName, setNewCatName] = useState('');

  // Forms state for Projects
  const [projTitle, setProjTitle] = useState('');
  const [projStatus, setProjStatus] = useState<ProjectStatus>('en_cours');
  const [projDomain, setProjDomain] = useState('protection-enfant');
  const [projZone, setProjZone] = useState('Sud-Kivu');
  const [projLocality, setProjLocality] = useState('Uvira');
  const [projSummary, setProjSummary] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projResults, setProjResults] = useState('');
  const [projCover, setProjCover] = useState('');

  // Zones form
  const [zoneProvince, setZoneProvince] = useState<ZoneLocality['province']>('Sud-Kivu');
  const [zoneName, setZoneName] = useState('');
  const [zoneRole, setZoneRole] = useState("Zone d'intervention");
  const [zoneNotes, setZoneNotes] = useState('');

  // Settings form
  const [settingsDraft, setSettingsDraft] = useState<SiteSettings | null>(null);
  const [pickerTarget, setPickerTarget] = useState<null | 'article' | 'project' | 'logo'>(null);

  const notify = useCallback((text: string, isError = false) => {
    setToast({ text, isError });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const loadOverview = useCallback(async () => {
    if (!token) return;
    try {
      const res = await adminFetch('/api/admin/overview');
      if (res.status === 401) {
        navigate('/admin/login', { replace: true });
        return;
      }
      const data = (await res.json()) as FullAdminOverview;
      setOverview(data);
      setSettingsDraft(data.settings);
    } catch {
      notify('Erreur de chargement du back-office.', true);
    } finally {
      setLoading(false);
    }
  }, [token, adminFetch, navigate, notify]);

  useEffect(() => {
    if (!token) {
      navigate('/admin/login', { replace: true });
      return;
    }
    void loadOverview();
  }, [token, navigate, loadOverview]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadOverview(), refreshSiteData()]);
  }, [loadOverview, refreshSiteData]);

  const uploadFile = async (file: File): Promise<string | null> => {
    const reader = new FileReader();
    const base64Data = await new Promise<string>((resolve, reject) => {
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const res = await adminFetch('/api/admin/upload', {
      method: 'POST',
      body: JSON.stringify({ fileName: file.name, base64Data }),
    });
    const json = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !json.url) {
      notify(json.error || "Échec de l'envoi du fichier.", true);
      return null;
    }
    notify('Fichier importé.');
    return json.url;
  };

  if (!user || !overview) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-sm text-slate-600">
        {loading ? 'Chargement de l’espace d’administration...' : 'Redirection...'}
      </div>
    );
  }

  const role: UserRole = user.role;
  const canEditSettings = role === 'super_admin' || role === 'admin';
  const canManageComm = role === 'super_admin' || role === 'admin' || role === 'comm_manager';

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard; visible: boolean }> = [
    { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard, visible: true },
    { id: 'pages', label: 'Pages & Domaines', icon: Building2, visible: canManageComm },
    { id: 'articles', label: 'Publications & Catégories', icon: Newspaper, visible: true },
    { id: 'projects', label: 'Projets', icon: FolderKanban, visible: true },
    { id: 'partners', label: 'Réseau & Alliances', icon: Handshake, visible: canManageComm },
    { id: 'media', label: 'Médiathèque & Galerie', icon: Images, visible: true },
    { id: 'zones', label: "Zones d'intervention", icon: MapPin, visible: canEditSettings },
    { id: 'messages', label: 'Messages reçus', icon: Mail, visible: canManageComm },
    { id: 'newsletter', label: 'Newsletter', icon: BookOpen, visible: canManageComm },
    { id: 'users', label: 'Utilisateurs & Rôles', icon: Users, visible: role === 'super_admin' },
    { id: 'settings', label: 'Paramètres', icon: Settings, visible: canEditSettings },
    { id: 'erp', label: 'Architecture ERP', icon: ShieldCheck, visible: canEditSettings },
  ];

  const handleCreateArticle = async (e: FormEvent) => {
    e.preventDefault();
    const res = await adminFetch('/api/admin/articles', {
      method: 'POST',
      body: JSON.stringify({
        title: artTitle,
        categoryId: artCat,
        excerpt: artExcerpt,
        content: artContent,
        coverImageUrl: artCover,
        documentId: artDocId || undefined,
        published: true,
        autoPublishSocial: artAutoSocial,
      }),
    });
    const json = (await res.json()) as {
      error?: string;
      article?: ArticleItem;
      socialResults?: Array<{ platform: string; ok: boolean; detail: string }>;
    };
    if (!res.ok) {
      notify(json.error || "Erreur lors de la publication de l'article.", true);
      return;
    }
    setArtTitle('');
    setArtExcerpt('');
    setArtContent('');
    setArtCover('');
    setArtDocId('');

    const apiSucceeded = (json.socialResults || []).filter((r) => r.ok);
    if (apiSucceeded.length > 0) {
      notify(
        `Publication enregistrée et diffusée automatiquement (${apiSucceeded.map((s) => s.platform).join(', ')}).`,
      );
    } else {
      notify('Publication enregistrée.');
      if (artAutoSocial && json.article) {
        setSocialModalArticle(json.article);
      }
    }
    await refreshAll();
  };

  const handleCreateProject = async (e: FormEvent) => {
    e.preventDefault();
    const res = await adminFetch('/api/admin/projects', {
      method: 'POST',
      body: JSON.stringify({
        title: projTitle,
        status: projStatus,
        domainSlug: projDomain,
        zone: projZone,
        locality: projLocality,
        summary: projSummary,
        description: projDesc,
        documentedResults: projResults
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        coverImageUrl: projCover,
        published: true,
      }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify(json.error || 'Erreur lors de la création du projet.', true);
      return;
    }
    setProjTitle('');
    setProjSummary('');
    setProjDesc('');
    setProjResults('');
    setProjCover('');
    notify('Projet enregistré.');
    await refreshAll();
  };

  const stats = overview.stats;
  const maxBar = Math.max(
    stats.projectsCount,
    stats.articlesCount,
    stats.partnersCount,
    stats.messagesCount,
    stats.subscribersCount,
    1,
  );

  const visibleNavItems = navItems.filter((item) => item.visible);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      <SeoHead
        title="Tableau de bord Administration — OSEF-RDC"
        description="Back-office de gestion institutionnelle d'OSEF-RDC."
      />

      {/* Mobile / Tablet Sticky Header + Always-Visible Horizontal Tabs (< 1024px) */}
      <div className="lg:hidden sticky top-0 z-30 bg-[#0A2545] text-slate-200 border-b border-slate-800">
        <div className="px-4 h-14 flex items-center justify-between gap-3">
          <Link to="/" className="shrink-0">
            <BrandMark acronym={overview.settings.acronym} logoUrl={overview.settings.logoUrl} light />
          </Link>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/"
              className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10 whitespace-nowrap shrink-0"
            >
              Site public
            </Link>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/admin/login');
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-red-600/90 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-600 cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Quitter
            </button>
          </div>
        </div>
        <nav
          className="px-4 py-2 border-t border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          aria-label="Onglets d'administration mobile"
        >
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#1B6B4A] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Desktop Sticky Sidebar (>= 1024px) */}
      <aside className="hidden lg:flex lg:w-64 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto bg-[#0A2545] text-slate-200 flex-col justify-between shrink-0">
        <div className="p-5 space-y-6">
          <div className="flex items-center justify-between">
            <Link to="/">
              <BrandMark acronym={overview.settings.acronym} logoUrl={overview.settings.logoUrl} light />
            </Link>
          </div>

          <nav className="space-y-1" aria-label="Menu d'administration">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1B6B4A] text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-5 border-t border-slate-800 space-y-3">
          <div className="text-xs">
            <p className="font-semibold text-white truncate">{user.fullName}</p>
            <p className="text-slate-400 truncate">{user.email}</p>
            <p className="text-amber-300 mt-0.5">{user.role}</p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="flex-1 text-center rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10"
            >
              Site public
            </Link>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/admin/login');
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-red-600/90 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-600 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Quitter
            </button>
          </div>
        </div>
      </aside>

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-7xl mx-auto w-full flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500">Administration OSEF-RDC · {user.fullName}</p>
              <h1 className="font-serif text-xl font-semibold text-[#0F3460]">
                {navItems.find((n) => n.id === tab)?.label}
              </h1>
            </div>
            {toast && (
              <div
                role="status"
                className={`rounded-lg px-4 py-2 text-xs font-medium border ${
                  toast.isError
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : 'bg-[#E8F3EE] border-[#1B6B4A]/25 text-[#1B6B4A]'
                }`}
              >
                {toast.text}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
          {/* 1. DASHBOARD */}
          {tab === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                {[
                  { label: 'Projets', value: stats.projectsCount },
                  { label: 'Publications', value: stats.articlesCount },
                  { label: 'Partenaires', value: stats.partnersCount },
                  { label: 'Messages', value: stats.messagesCount },
                  { label: 'Abonnés actifs', value: stats.activeSubscribersCount },
                ].map((kpi) => (
                  <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-5">
                    <p className="text-xs text-slate-500">{kpi.label}</p>
                    <p className="font-mono text-2xl font-semibold text-[#0F3460] tabular-nums mt-1">
                      {kpi.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Real Data Distribution Chart */}
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div>
                    <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
                      Synthèse des données enregistrées
                    </h2>
                    <p className="text-xs text-slate-500">
                      Compteurs réels issus directement de la base de données.
                    </p>
                  </div>
                  <div className="space-y-3.5">
                    {[
                      { label: 'Projets en cours', count: stats.projectsByStatus.en_cours, color: 'bg-[#0F3460]' },
                      { label: 'Projets réalisés', count: stats.projectsByStatus.realise, color: 'bg-[#1B6B4A]' },
                      { label: 'Projets en préparation', count: stats.projectsByStatus.en_preparation, color: 'bg-[#D97706]' },
                      { label: 'Publications & articles', count: stats.articlesCount, color: 'bg-slate-700' },
                      { label: 'Messages reçus', count: stats.messagesCount, color: 'bg-slate-500' },
                      { label: 'Abonnés newsletter', count: stats.subscribersCount, color: 'bg-emerald-700' },
                    ].map((row) => (
                      <div key={row.label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-700 font-medium">{row.label}</span>
                          <span className="font-mono tabular-nums text-[#0F3460]">{row.count}</span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${row.color}`}
                            style={{ width: `${Math.round((row.count / maxBar) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recent Activity */}
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
                    Activités récentes
                  </h2>
                  {stats.recentActivity.length === 0 ? (
                    <p className="text-xs text-slate-500">Aucune action enregistrée pour le moment.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 text-xs space-y-2">
                      {stats.recentActivity.map((act) => (
                        <li key={act.id} className="pt-2 first:pt-0">
                          <p className="font-medium text-[#0F3460]">
                            {act.action} — {act.entityLabel}
                          </p>
                          <p className="text-slate-500 tabular-nums">
                            {act.actorEmail} · {act.createdAt.slice(0, 16).replace('T', ' ')}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 2. INSTITUTIONAL PAGES & DOMAINS */}
          {tab === 'pages' && (
            <div className="space-y-8">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
                  Rubriques de la page « À propos »
                </h2>
                <div className="space-y-4">
                  {overview.institutionalSections.map((sec) => (
                    <SectionEditor
                      key={sec.id}
                      section={sec}
                      onSave={async (title, content) => {
                        const res = await adminFetch(`/api/admin/institutional-sections/${sec.id}`, {
                          method: 'PUT',
                          body: JSON.stringify({ title, content }),
                        });
                        if (res.ok) {
                          notify(`Rubrique « ${title} » enregistrée.`);
                          await refreshAll();
                        }
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 3. ARTICLES & CATEGORIES */}
          {tab === 'articles' && (
            <div className="space-y-6">
              <form onSubmit={handleCreateArticle} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
                  Publier un article, communiqué ou rapport
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    required
                    placeholder="Titre de la publication *"
                    value={artTitle}
                    onChange={(e) => setArtTitle(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <select
                    value={artCat}
                    onChange={(e) => setArtCat(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {overview.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  placeholder="Résumé / chapô"
                  value={artExcerpt}
                  onChange={(e) => setArtExcerpt(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <textarea
                  rows={5}
                  required
                  placeholder="Contenu complet de la publication *"
                  value={artContent}
                  onChange={(e) => setArtContent(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Image de couverture (URL, médiathèque ou importer)"
                      value={artCover}
                      onChange={(e) => setArtCover(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setPickerTarget('article')}
                      title="Choisir dans la médiathèque"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-medium text-[#0F3460] hover:bg-slate-50 cursor-pointer shrink-0"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Médiathèque
                    </button>
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      Image
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            const url = await uploadFile(f);
                            if (url) setArtCover(url);
                          }
                        }}
                      />
                    </label>
                  </div>
                  <select
                    value={artDocId}
                    onChange={(e) => setArtDocId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Document PDF joint (optionnel)</option>
                    {overview.documents.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="flex items-center gap-2.5 cursor-pointer text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={artAutoSocial}
                    onChange={(e) => setArtAutoSocial(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#0F3460]"
                  />
                  <span>
                    Diffuser sur nos réseaux sociaux juste après la publication (automatique via API si configuré, ou fenêtre de partage 1 clic)
                  </span>
                </label>

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0F3460] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Publier l’article
                </button>
              </form>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                  <div className="px-6 py-4 font-semibold text-sm text-[#0F3460]">
                    Publications ({overview.articles.length})
                  </div>
                  {overview.articles.length === 0 ? (
                    <p className="p-6 text-xs text-slate-500">Aucune publication enregistrée.</p>
                  ) : (
                    overview.articles.map((art) => (
                      <div key={art.id} className="px-6 py-4 flex flex-wrap items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-[#0F3460] truncate">{art.title}</p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            {art.publishedAt} · {art.published ? 'Publié' : 'Brouillon'}
                            {art.socialDispatches && art.socialDispatches.length > 0
                              ? ` · ${art.socialDispatches.length} diffusion(s)`
                              : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setSocialModalArticle(art)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium bg-[#E8F3EE] text-[#1B6B4A] border border-[#1B6B4A]/25 rounded px-2.5 py-1 hover:bg-[#1B6B4A] hover:text-white transition-colors cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            Diffuser
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await adminFetch(`/api/admin/articles/${art.id}`, {
                                method: 'PUT',
                                body: JSON.stringify({
                                  coverImageUrl: art.coverImageUrl,
                                  published: !art.published,
                                }),
                              });
                              await refreshAll();
                            }}
                            className="text-xs border border-slate-300 rounded px-2.5 py-1 cursor-pointer"
                          >
                            {art.published ? 'Dépublier' : 'Publier'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await adminFetch(`/api/admin/articles/${art.id}`, { method: 'DELETE' });
                              await refreshAll();
                            }}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4 h-fit">
                  <h3 className="font-serif text-base font-semibold text-[#0F3460]">Catégories</h3>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newCatName.trim()) return;
                      await adminFetch('/api/admin/categories', {
                        method: 'POST',
                        body: JSON.stringify({ name: newCatName }),
                      });
                      setNewCatName('');
                      await refreshAll();
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      placeholder="Nouvelle catégorie"
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#1B6B4A] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Ajouter
                    </button>
                  </form>
                  <ul className="divide-y divide-slate-100 text-xs">
                    {overview.categories.map((cat) => (
                      <li key={cat.id} className="py-2 flex items-center justify-between">
                        <span>{cat.name}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminFetch(`/api/admin/categories/${cat.id}`, { method: 'DELETE' });
                            await refreshAll();
                          }}
                          className="text-red-600 hover:underline cursor-pointer"
                        >
                          Supprimer
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* 4. PROJECTS */}
          {tab === 'projects' && (
            <div className="space-y-6">
              <form onSubmit={handleCreateProject} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
                  Créer une fiche projet
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <input
                    type="text"
                    required
                    placeholder="Intitulé du projet *"
                    value={projTitle}
                    onChange={(e) => setProjTitle(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <select
                    value={projStatus}
                    onChange={(e) => setProjStatus(e.target.value as ProjectStatus)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="en_cours">En cours</option>
                    <option value="realise">Réalisé</option>
                    <option value="en_preparation">En préparation</option>
                  </select>
                  <select
                    value={projDomain}
                    onChange={(e) => setProjDomain(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {overview.domains.map((d) => (
                      <option key={d.id} value={d.slug}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <input
                    type="text"
                    placeholder="Province (ex. Sud-Kivu)"
                    value={projZone}
                    onChange={(e) => setProjZone(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Localité (ex. Uvira)"
                    value={projLocality}
                    onChange={(e) => setProjLocality(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Image couverture"
                      value={projCover}
                      onChange={(e) => setProjCover(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setPickerTarget('project')}
                      title="Choisir dans la médiathèque"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-medium text-[#0F3460] hover:bg-slate-50 cursor-pointer shrink-0"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                    </button>
                    <label className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-2 text-xs cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            const url = await uploadFile(f);
                            if (url) setProjCover(url);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Résumé synthétique"
                  value={projSummary}
                  onChange={(e) => setProjSummary(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <textarea
                    rows={3}
                    placeholder="Description détaillée du projet"
                    value={projDesc}
                    onChange={(e) => setProjDesc(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <textarea
                    rows={3}
                    placeholder="Résultats documentés (un résultat par ligne)"
                    value={projResults}
                    onChange={(e) => setProjResults(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0F3460] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Enregistrer le projet
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                <div className="px-6 py-4 font-semibold text-sm text-[#0F3460]">
                  Projets enregistrés ({overview.projects.length})
                </div>
                {overview.projects.length === 0 ? (
                  <p className="p-6 text-xs text-slate-500">Aucun projet enregistré.</p>
                ) : (
                  overview.projects.map((p: ProjectItem) => (
                    <div key={p.id} className="px-6 py-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold text-sm text-[#0F3460]">{p.title}</p>
                        <p className="text-xs text-slate-500">
                          {p.status} · {p.zone} ({p.locality}) · {p.published ? 'Publié' : 'Masqué'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await adminFetch(`/api/admin/projects/${p.id}`, {
                              method: 'PUT',
                              body: JSON.stringify({
                                coverImageUrl: p.coverImageUrl,
                                published: !p.published,
                              }),
                            });
                            await refreshAll();
                          }}
                          className="text-xs border border-slate-300 rounded px-2.5 py-1 cursor-pointer"
                        >
                          {p.published ? 'Masquer' : 'Publier'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminFetch(`/api/admin/projects/${p.id}`, { method: 'DELETE' });
                            await refreshAll();
                          }}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 5. PARTNERS */}
          {tab === 'partners' && (
            <PartnersPanel
              overview={overview}
              userRole={role}
              adminFetch={adminFetch}
              onUploadFile={uploadFile}
              onRefresh={refreshAll}
              notify={notify}
            />
          )}

          {/* 6. GALLERY, MEDIA LIBRARY & DOCUMENTS */}
          {tab === 'media' && (
            <MediaManagerPanel
              overview={overview}
              userRole={role}
              adminFetch={adminFetch}
              onUploadFile={uploadFile}
              onRefresh={refreshAll}
              notify={notify}
              onCreateArticleFromMedia={({ title, excerpt, imageUrl }) => {
                setArtTitle(title);
                if (excerpt) setArtExcerpt(excerpt);
                setArtCover(imageUrl);
                setTab('articles');
                notify('Photo et titre pré-chargés dans l’éditeur de publication.');
              }}
            />
          )}

          {/* 7. ZONES */}
          {tab === 'zones' && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await adminFetch('/api/admin/zones', {
                    method: 'POST',
                    body: JSON.stringify({
                      province: zoneProvince,
                      name: zoneName,
                      role: zoneRole,
                      notes: zoneNotes,
                      active: true,
                    }),
                  });
                  setZoneName('');
                  setZoneNotes('');
                  notify('Localité ajoutée.');
                  await refreshAll();
                }}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
                  Ajouter une zone ou localité d’intervention
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <select
                    value={zoneProvince}
                    onChange={(e) => setZoneProvince(e.target.value as ZoneLocality['province'])}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Sud-Kivu">Sud-Kivu</option>
                    <option value="Nord-Kivu">Nord-Kivu</option>
                    <option value="Autre">Autre province RDC</option>
                  </select>
                  <input
                    type="text"
                    required
                    placeholder="Territoire / Ville *"
                    value={zoneName}
                    onChange={(e) => setZoneName(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Rôle (ex. Antenne locale)"
                    value={zoneRole}
                    onChange={(e) => setZoneRole(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Précisions sur l’implantation"
                  value={zoneNotes}
                  onChange={(e) => setZoneNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0F3460] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Ajouter la localité
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                {overview.zones.map((z) => (
                  <div key={z.id} className="px-6 py-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold text-sm text-[#0F3460]">
                        {z.province} — {z.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {z.role} {z.notes ? `· ${z.notes}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminFetch(`/api/admin/zones/${z.id}`, { method: 'DELETE' });
                        await refreshAll();
                      }}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 8. MESSAGES & NEWSLETTER */}
          {(tab === 'messages' || tab === 'newsletter') && (
            <MessagesAndNewsletterPanel
              mode={tab}
              overview={overview}
              userRole={role}
              adminFetch={adminFetch}
              onUploadFile={uploadFile}
              onRefresh={refreshAll}
              notify={notify}
            />
          )}

          {/* 9. USERS */}
          {tab === 'users' && (
            <UsersPanel
              overview={overview}
              userRole={role}
              adminFetch={adminFetch}
              onUploadFile={uploadFile}
              onRefresh={refreshAll}
              notify={notify}
            />
          )}

          {/* 10. SETTINGS */}
          {tab === 'settings' && settingsDraft && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await adminFetch('/api/admin/settings', {
                  method: 'PUT',
                  body: JSON.stringify(settingsDraft),
                });
                if (res.ok) {
                  notify('Paramètres enregistrés.');
                  await refreshAll();
                } else {
                  notify('Erreur lors de la sauvegarde.', true);
                }
              }}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
            >
              <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
                Paramètres institutionnels, logo & SEO
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Nom complet</label>
                  <input
                    type="text"
                    value={settingsDraft.orgName}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, orgName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Sigle</label>
                  <input
                    type="text"
                    value={settingsDraft.acronym}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, acronym: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Slogan</label>
                  <input
                    type="text"
                    value={settingsDraft.slogan}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, slogan: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Directrice Exécutive</label>
                  <input
                    type="text"
                    value={settingsDraft.executiveDirector}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, executiveDirector: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Email officiel</label>
                  <input
                    type="email"
                    value={settingsDraft.email}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, email: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Téléphone</label>
                  <input
                    type="text"
                    value={settingsDraft.phone}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Siège social</label>
                  <input
                    type="text"
                    value={settingsDraft.headquarters}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, headquarters: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Logo officiel (URL ou importer)</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={settingsDraft.logoUrl}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, logoUrl: e.target.value })}
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setPickerTarget('logo')}
                      title="Choisir dans la médiathèque"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-medium text-[#0F3460] hover:bg-slate-50 cursor-pointer shrink-0"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                    </button>
                    <label className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      Logo
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            const url = await uploadFile(f);
                            if (url) setSettingsDraft({ ...settingsDraft, logoUrl: url });
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Titre SEO principal</label>
                  <input
                    type="text"
                    value={settingsDraft.seoTitle}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, seoTitle: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Meta description SEO</label>
                  <input
                    type="text"
                    value={settingsDraft.seoDescription}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, seoDescription: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Page Facebook officielle</label>
                  <input
                    type="url"
                    placeholder="https://facebook.com/..."
                    value={settingsDraft.socialLinks.facebook}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        socialLinks: { ...settingsDraft.socialLinks, facebook: e.target.value },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Page LinkedIn officielle</label>
                  <input
                    type="url"
                    placeholder="https://linkedin.com/company/..."
                    value={settingsDraft.socialLinks.linkedin}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        socialLinks: { ...settingsDraft.socialLinks, linkedin: e.target.value },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Compte X / Twitter</label>
                  <input
                    type="url"
                    placeholder="https://x.com/..."
                    value={settingsDraft.socialLinks.twitter}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        socialLinks: { ...settingsDraft.socialLinks, twitter: e.target.value },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Chaîne / Contact WhatsApp</label>
                  <input
                    type="url"
                    placeholder="https://wa.me/..."
                    value={settingsDraft.socialLinks.whatsapp}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        socialLinks: { ...settingsDraft.socialLinks, whatsapp: e.target.value },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="rounded-lg bg-[#0F3460] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0A2545] cursor-pointer"
              >
                Enregistrer les paramètres
              </button>
            </form>
          )}

          {/* 11. ERP PHASE 2 ARCHITECTURE */}
          {tab === 'erp' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div>
                <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
                  Architecture ERP Institutionnel (Phase 2)
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Ces modules sont préparés dans le schéma SQL (`supabase/schema.sql`) et les points d’extension serveur (`server/erp.ts`) pour permettre l’intégration ultérieure de l’ERP interne sans refonte du site.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {overview.erpBlueprint.map((mod) => (
                  <div key={mod.id} className="border border-slate-200 rounded-xl p-4 bg-[#F8FAFC] space-y-1.5">
                    <p className="font-mono text-xs text-[#1B6B4A]">{mod.tableName}</p>
                    <h3 className="font-serif text-base font-semibold text-[#0F3460]">{mod.title}</h3>
                    <p className="text-xs text-slate-600">{mod.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {pickerTarget && (
        <MediaPickerModal
          title={
            pickerTarget === 'article'
              ? 'Choisir une image de couverture pour la publication'
              : pickerTarget === 'project'
                ? 'Choisir une image de couverture pour le projet'
                : 'Choisir le logo officiel'
          }
          selectedUrl={
            pickerTarget === 'article'
              ? artCover
              : pickerTarget === 'project'
                ? projCover
                : settingsDraft?.logoUrl
          }
          adminFetch={adminFetch}
          onUploadFile={uploadFile}
          onSelect={(url) => {
            if (pickerTarget === 'article') setArtCover(url);
            if (pickerTarget === 'project') setProjCover(url);
            if (pickerTarget === 'logo' && settingsDraft) {
              setSettingsDraft({ ...settingsDraft, logoUrl: url });
            }
            setPickerTarget(null);
          }}
          onClose={() => setPickerTarget(null)}
        />
      )}

      {socialModalArticle && (
        <SocialPublishModal
          article={
            overview.articles.find((a) => a.id === socialModalArticle.id) || socialModalArticle
          }
          categoryName={
            overview.categories.find((c) => c.id === socialModalArticle.categoryId)?.name ||
            'Publication'
          }
          adminFetch={adminFetch}
          onClose={() => setSocialModalArticle(null)}
          onRefresh={refreshAll}
          notify={notify}
        />
      )}
    </div>
  );
}

function SectionEditor({
  section,
  onSave,
}: {
  section: InstitutionalSection;
  onSave: (title: string, content: string) => Promise<void>;
}) {
  const [title, setTitle] = useState(section.title);
  const [content, setContent] = useState(section.content);
  const [saving, setSaving] = useState(false);

  return (
    <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-[#F8FAFC]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="font-serif font-semibold text-sm text-[#0F3460] bg-white border border-slate-300 rounded-lg px-3 py-1.5"
        />
        <button
          type="button"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            await onSave(title, content);
            setSaving(false);
          }}
          className="rounded-lg bg-[#0F3460] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
        >
          {saving ? '...' : 'Enregistrer'}
        </button>
      </div>
      <textarea
        rows={3}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Rédigez ici le contenu officiel de cette rubrique..."
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
      />
    </div>
  );
}
