import { useState, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  Handshake,
  KeyRound,
  Link2,
  LogOut,
  Mail,
  Pencil,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { SafeImage } from '../../components/SafeImage';
import { MediaPickerModal } from './MediaPickerModal';
import type {
  AdminDashboardStats,
  AdminUserPublic,
  ContactMessage,
  DocumentItem,
  GalleryActivityType,
  GalleryItem,
  IntegrationConnectorStatus,
  NewsletterCampaign,
  NewsletterSubscriber,
  OrganizationSocialAccountPublic,
  PartnerCategory,
  PartnerItem,
  ProjectItem,
  SiteSettings,
  SocialDispatchHistoryEntry,
  SocialPermissions,
  SocialPublishRequest,
  UserRole,
  ZoneLocality,
} from '../../types/osef';

interface ErpModule {
  id: string;
  title: string;
  tableName: string;
  status: string;
  description: string;
  requiredRoles: string[];
}

export interface AdminOverviewPayload {
  stats: AdminDashboardStats;
  settings: SiteSettings;
  partners: PartnerItem[];
  gallery: GalleryItem[];
  documents: DocumentItem[];
  projects: ProjectItem[];
  zones: ZoneLocality[];
  messages: ContactMessage[];
  subscribers: NewsletterSubscriber[];
  newsletterCampaigns?: NewsletterCampaign[];
  connectorStatus?: IntegrationConnectorStatus;
  currentUserPermissions?: SocialPermissions;
  socialAccounts?: OrganizationSocialAccountPublic[];
  socialPublishRequests?: SocialPublishRequest[];
  socialDispatchHistory?: SocialDispatchHistoryEntry[];
  users: AdminUserPublic[];
  erpBlueprint: ErpModule[];
}

interface HelperProps {
  overview: AdminOverviewPayload;
  userRole: UserRole;
  currentUserId?: string;
  adminFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onUploadFile: (file: File) => Promise<string | null>;
  onRefresh: () => Promise<void>;
  notify: (msg: string, isError?: boolean) => void;
}

const PARTNER_CATEGORY_LABELS: Record<PartnerCategory, string> = {
  institutionnel: 'Partenaire institutionnel',
  technique: 'Partenaire technique',
  financier: 'Partenaire financier',
  onu_international: 'Agence ONU / Internationale',
  societe_civile: 'Société civile',
};

export function PartnersPanel({
  overview,
  userRole,
  adminFetch,
  onUploadFile,
  onRefresh,
  notify,
}: HelperProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<PartnerCategory>('technique');
  const [description, setDescription] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [saving, setSaving] = useState(false);

  const [editingPartner, setEditingPartner] = useState<PartnerItem | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<null | 'create' | 'edit'>(null);

  const canDelete = userRole === 'super_admin' || userRole === 'admin';

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await adminFetch('/api/admin/partners', {
        method: 'POST',
        body: JSON.stringify({ name, category, description, logoUrl, websiteUrl, published: true }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify(json.error || 'Erreur lors de la création du partenaire.', true);
        return;
      }
      setName('');
      setDescription('');
      setLogoUrl('');
      setWebsiteUrl('');
      notify('Partenaire enregistré.');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingPartner) return;
    setSavingEdit(true);
    try {
      const res = await adminFetch(`/api/admin/partners/${editingPartner.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editingPartner.name,
          category: editingPartner.category,
          description: editingPartner.description,
          logoUrl: editingPartner.logoUrl,
          websiteUrl: editingPartner.websiteUrl,
          published: editingPartner.published,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify(json.error || 'Erreur lors de la modification du partenaire.', true);
        return;
      }
      setEditingPartner(null);
      notify('Partenaire et logo mis à jour.');
      await onRefresh();
    } finally {
      setSavingEdit(false);
    }
  };

  const handleQuickLogoUpload = async (partner: PartnerItem, file: File) => {
    const uploadedUrl = await onUploadFile(file);
    if (!uploadedUrl) return;
    const res = await adminFetch(`/api/admin/partners/${partner.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: partner.name,
        category: partner.category,
        description: partner.description,
        logoUrl: uploadedUrl,
        websiteUrl: partner.websiteUrl,
        published: partner.published,
      }),
    });
    if (res.ok) {
      notify(`Logo enregistré pour ${partner.name}.`);
      if (editingPartner?.id === partner.id) {
        setEditingPartner({ ...editingPartner, logoUrl: uploadedUrl });
      }
      await onRefresh();
    } else {
      notify('Erreur lors de la mise à jour du logo.', true);
    }
  };

  const handleTogglePublished = async (partner: PartnerItem) => {
    const res = await adminFetch(`/api/admin/partners/${partner.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: partner.name,
        category: partner.category,
        description: partner.description,
        logoUrl: partner.logoUrl,
        websiteUrl: partner.websiteUrl,
        published: !partner.published,
      }),
    });
    if (res.ok) {
      notify(partner.published ? 'Partenaire masqué du site public.' : 'Partenaire publié sur le site public.');
      await onRefresh();
    }
  };

  const handleDelete = async (id: string) => {
    const res = await adminFetch(`/api/admin/partners/${id}`, { method: 'DELETE' });
    if (res.ok) {
      if (editingPartner?.id === id) setEditingPartner(null);
      notify('Partenaire supprimé.');
      await onRefresh();
    } else {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      notify(json.error || 'Suppression réservée aux administrateurs.', true);
    }
  };

  return (
    <div className="space-y-6">
      {/* Inline Editor when a partner is selected */}
      {editingPartner && (
        <form
          onSubmit={handleSaveEdit}
          className="bg-[#E8F3EE]/60 border border-[#1B6B4A]/30 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#1B6B4A]">Modification du partenaire</p>
              <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
                {editingPartner.name}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setEditingPartner(null)}
              className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 hover:text-[#0F3460] cursor-pointer"
              aria-label="Fermer l'édition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nom officiel *</label>
              <input
                type="text"
                required
                value={editingPartner.name}
                onChange={(e) => setEditingPartner({ ...editingPartner, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Catégorie</label>
              <select
                value={editingPartner.category}
                onChange={(e) =>
                  setEditingPartner({
                    ...editingPartner,
                    category: e.target.value as PartnerCategory,
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="institutionnel">Partenaire institutionnel</option>
                <option value="technique">Partenaire technique</option>
                <option value="financier">Partenaire financier</option>
                <option value="onu_international">Agence ONU / Internationale</option>
                <option value="societe_civile">Société civile</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Présentation</label>
            <textarea
              rows={2}
              value={editingPartner.description}
              onChange={(e) =>
                setEditingPartner({ ...editingPartner, description: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-7 space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Logo du partenaire (URL, médiathèque ou importer)
              </label>
              <div className="flex flex-wrap sm:flex-nowrap gap-2">
                <input
                  type="text"
                  placeholder="URL du logo ou importer un fichier"
                  value={editingPartner.logoUrl}
                  onChange={(e) =>
                    setEditingPartner({ ...editingPartner, logoUrl: e.target.value })
                  }
                  className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setPickerTarget('edit')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-[#0F3460] hover:bg-slate-50 cursor-pointer shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Médiathèque
                </button>
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  Importer
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        const url = await onUploadFile(f);
                        if (url) setEditingPartner({ ...editingPartner, logoUrl: url });
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Site web officiel</label>
              <input
                type="url"
                placeholder="https://..."
                value={editingPartner.websiteUrl}
                onChange={(e) =>
                  setEditingPartner({ ...editingPartner, websiteUrl: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#1B6B4A]/20">
            <div className="flex items-center gap-4">
              {editingPartner.logoUrl ? (
                <div className="h-12 w-12 rounded-lg bg-white border border-slate-200 p-1 flex items-center justify-center overflow-hidden">
                  <SafeImage
                    src={editingPartner.logoUrl}
                    alt={editingPartner.name}
                    className="max-h-full max-w-full object-contain"
                    fallbackTitle={editingPartner.name}
                  />
                </div>
              ) : null}
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingPartner.published}
                  onChange={(e) =>
                    setEditingPartner({ ...editingPartner, published: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-[#0F3460]"
                />
                Visible dans le diaporama d’accueil et la page Partenaires
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditingPartner(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B6B4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#15573C] cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {savingEdit ? 'Enregistrement...' : 'Enregistrer les modifications'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Existing Partners List with Direct Logo Upload & Edit */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
              Réseau & Alliances — Partenaires ({overview.partners.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ajoutez ou modifiez le logo de chaque partenaire : ils défilent automatiquement toutes les 3 secondes en page d’accueil.
            </p>
          </div>
        </div>

        {overview.partners.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">Aucun partenaire enregistré pour le moment.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {overview.partners.map((p) => (
              <div
                key={p.id}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  {p.logoUrl ? (
                    <div className="h-14 w-14 rounded-xl bg-white border border-slate-200 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                      <SafeImage
                        src={p.logoUrl}
                        alt={`Logo ${p.name}`}
                        className="max-h-full max-w-full object-contain"
                        fallbackTitle={p.name}
                      />
                    </div>
                  ) : (
                    <div className="h-14 w-14 rounded-xl bg-slate-100 border border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 shrink-0">
                      <Handshake className="w-5 h-5" />
                      <span className="text-[9px] mt-0.5">Sans logo</span>
                    </div>
                  )}

                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold text-sm text-[#0F3460] truncate">{p.name}</p>
                    <p className="text-xs text-slate-500">
                      {PARTNER_CATEGORY_LABELS[p.category]} · {p.published ? 'Publié' : 'Masqué'}
                      {p.websiteUrl ? ` · ${p.websiteUrl}` : ''}
                    </p>
                    {p.description && (
                      <p className="text-xs text-slate-600 line-clamp-1">{p.description}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0F3460] hover:bg-slate-50 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {p.logoUrl ? 'Changer logo' : 'Ajouter logo'}
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) await handleQuickLogoUpload(p, f);
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => setEditingPartner(p)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Modifier
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTogglePublished(p)}
                    title={p.published ? 'Masquer du site' : 'Publier sur le site'}
                    aria-label={p.published ? `Masquer ${p.name}` : `Publier ${p.name}`}
                    className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#0F3460] cursor-pointer"
                  >
                    {p.published ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id)}
                      aria-label={`Supprimer ${p.name}`}
                      className="p-2 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add New Partner Form */}
      <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h3 className="font-serif text-lg font-semibold text-[#0F3460]">
          Ajouter un nouveau partenaire officiel
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input
            type="text"
            required
            placeholder="Nom du partenaire *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as PartnerCategory)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="institutionnel">Partenaire institutionnel</option>
            <option value="technique">Partenaire technique</option>
            <option value="financier">Partenaire financier</option>
            <option value="onu_international">Agence ONU / Internationale</option>
            <option value="societe_civile">Société civile</option>
          </select>
        </div>
        <textarea
          rows={2}
          placeholder="Présentation du partenariat"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="URL du logo ou choisir →"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => setPickerTarget('create')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-medium text-[#0F3460] hover:bg-slate-50 cursor-pointer shrink-0"
              title="Choisir dans la médiathèque"
            >
              <FolderOpen className="w-3.5 h-3.5" />
            </button>
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5" />
              Importer
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    const url = await onUploadFile(f);
                    if (url) setLogoUrl(url);
                  }
                }}
              />
            </label>
          </div>
          <input
            type="url"
            placeholder="Site web officiel (https://...)"
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F3460] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A2545] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Enregistrer le partenaire
        </button>
      </form>

      {pickerTarget && (
        <MediaPickerModal
          title="Choisir un logo partenaire"
          selectedUrl={pickerTarget === 'edit' ? editingPartner?.logoUrl : logoUrl}
          adminFetch={adminFetch}
          onUploadFile={onUploadFile}
          onSelect={(url) => {
            if (pickerTarget === 'edit' && editingPartner) {
              setEditingPartner({ ...editingPartner, logoUrl: url });
            } else {
              setLogoUrl(url);
            }
            setPickerTarget(null);
          }}
          onClose={() => setPickerTarget(null)}
        />
      )}
    </div>
  );
}

export function MediaAndDocsPanel({ overview, adminFetch, onUploadFile, onRefresh, notify }: HelperProps) {
  const [gTitle, setGTitle] = useState('');
  const [gType, setGType] = useState<'photo' | 'video'>('photo');
  const [gUrl, setGUrl] = useState('');
  const [gActivity, setGActivity] = useState<GalleryActivityType>('terrain');
  const [gProjectId, setGProjectId] = useState('');
  const [gLocation, setGLocation] = useState('');
  const [gDesc, setGDesc] = useState('');

  const [dTitle, setDTitle] = useState('');
  const [dUrl, setDUrl] = useState('');
  const [dCategory, setDCategory] = useState('Rapport institutionnel');

  const addMedia = async (e: FormEvent) => {
    e.preventDefault();
    const res = await adminFetch('/api/admin/gallery', {
      method: 'POST',
      body: JSON.stringify({
        title: gTitle,
        mediaType: gType,
        mediaUrl: gUrl,
        activityType: gActivity,
        projectId: gProjectId || undefined,
        location: gLocation,
        description: gDesc,
        published: true,
      }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify(json.error || "Erreur d'ajout média.", true);
      return;
    }
    setGTitle('');
    setGUrl('');
    setGLocation('');
    setGDesc('');
    notify('Média ajouté à la galerie.');
    await onRefresh();
  };

  const addDocument = async (e: FormEvent) => {
    e.preventDefault();
    const res = await adminFetch('/api/admin/documents', {
      method: 'POST',
      body: JSON.stringify({
        title: dTitle,
        fileUrl: dUrl,
        fileType: 'PDF',
        category: dCategory,
        published: true,
      }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify(json.error || "Erreur d'ajout document.", true);
      return;
    }
    setDTitle('');
    setDUrl('');
    notify('Document enregistré.');
    await onRefresh();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="space-y-6">
        <form onSubmit={addMedia} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-serif text-lg font-semibold text-[#0F3460]">Ajouter à la galerie</h2>
          <input
            type="text"
            required
            placeholder="Titre du média *"
            value={gTitle}
            onChange={(e) => setGTitle(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={gType}
              onChange={(e) => setGType(e.target.value as 'photo' | 'video')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="photo">Photographie</option>
              <option value="video">Vidéo</option>
            </select>
            <select
              value={gActivity}
              onChange={(e) => setGActivity(e.target.value as GalleryActivityType)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="terrain">Activité de terrain</option>
              <option value="formation">Formation</option>
              <option value="sensibilisation">Sensibilisation</option>
              <option value="institutionnel">Événement institutionnel</option>
            </select>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              required
              placeholder="URL média ou importer image →"
              value={gUrl}
              onChange={(e) => setGUrl(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5" />
              Fichier
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    const url = await onUploadFile(f);
                    if (url) setGUrl(url);
                  }
                }}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Localité (ex. Uvira)"
              value={gLocation}
              onChange={(e) => setGLocation(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={gProjectId}
              onChange={(e) => setGProjectId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Projet associé (optionnel)</option>
              {overview.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={2}
            placeholder="Légende / description"
            value={gDesc}
            onChange={(e) => setGDesc(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F3460] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Publier dans la galerie
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          <div className="px-5 py-3.5 font-semibold text-sm text-[#0F3460]">
            Médias ({overview.gallery.length})
          </div>
          {overview.gallery.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">Aucun média publié.</p>
          ) : (
            overview.gallery.map((g) => (
              <div key={g.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#0F3460] truncate">{g.title}</p>
                  <p className="text-xs text-slate-500">{g.mediaType} · {g.activityType}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await adminFetch(`/api/admin/gallery/${g.id}`, { method: 'DELETE' });
                    await onRefresh();
                  }}
                  className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="space-y-6">
        <form onSubmit={addDocument} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-serif text-lg font-semibold text-[#0F3460]">Ajouter un document PDF</h2>
          <input
            type="text"
            required
            placeholder="Titre du document *"
            value={dTitle}
            onChange={(e) => setDTitle(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            placeholder="Catégorie (ex. Rapport annuel)"
            value={dCategory}
            onChange={(e) => setDCategory(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <input
              type="text"
              required
              placeholder="URL du PDF ou importer →"
              value={dUrl}
              onChange={(e) => setDUrl(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5" />
              PDF
              <input
                type="file"
                accept=".pdf"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    const url = await onUploadFile(f);
                    if (url) setDUrl(url);
                  }
                }}
              />
            </label>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-[#1B6B4A] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Enregistrer le document
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          <div className="px-5 py-3.5 font-semibold text-sm text-[#0F3460]">
            Documents ({overview.documents.length})
          </div>
          {overview.documents.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">Aucun document enregistré.</p>
          ) : (
            overview.documents.map((d) => (
              <div key={d.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#0F3460] truncate">{d.title}</p>
                  <p className="text-xs text-slate-500">{d.category}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await adminFetch(`/api/admin/documents/${d.id}`, { method: 'DELETE' });
                    await onRefresh();
                  }}
                  className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function MessagesAndNewsletterPanel({
  mode,
  overview,
  adminFetch,
  onRefresh,
  notify,
}: HelperProps & { mode: 'messages' | 'newsletter' }) {
  const exportSubscribersCsv = () => {
    const header = 'Email,Nom,Statut,Date inscription\n';
    const rows = overview.subscribers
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

  if (mode === 'messages') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
            Messages de contact reçus ({overview.messages.length})
          </h2>
        </div>
        {overview.messages.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">Aucun message reçu pour le moment.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {overview.messages.map((m) => (
              <div key={m.id} className="p-6 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {m.createdAt.slice(0, 10)} · {m.requestType} · {m.email}
                      {m.phone ? ` · ${m.phone}` : ''}
                    </p>
                    <h3 className="font-serif text-base font-semibold text-[#0F3460] mt-1">
                      {m.subject}
                    </h3>
                    <p className="text-xs font-medium text-slate-600">
                      De : {m.fullName} {m.organization ? `(${m.organization})` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={m.status}
                      onChange={async (e) => {
                        await adminFetch(`/api/admin/messages/${m.id}`, {
                          method: 'PUT',
                          body: JSON.stringify({ status: e.target.value }),
                        });
                        notify('Statut du message mis à jour.');
                        await onRefresh();
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="nouveau">Nouveau</option>
                      <option value="lu">Lu</option>
                      <option value="traite">Traité</option>
                      <option value="archive">Archivé</option>
                    </select>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminFetch(`/api/admin/messages/${m.id}`, { method: 'DELETE' });
                        notify('Message supprimé.');
                        await onRefresh();
                      }}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="text-sm text-slate-700 whitespace-pre-line bg-[#F8FAFC] border border-slate-200 rounded-lg p-4">
                  {m.message}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
          Abonnés à la newsletter ({overview.subscribers.length})
        </h2>
        <button
          type="button"
          onClick={exportSubscribersCsv}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#0F3460] hover:bg-slate-50 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Exporter CSV
        </button>
      </div>
      {overview.subscribers.length === 0 ? (
        <p className="p-6 text-sm text-slate-500">Aucun abonné enregistré.</p>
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
              {overview.subscribers.map((sub) => (
                <tr key={sub.id} className="hover:bg-slate-50">
                  <td className="px-6 py-3 font-medium text-[#0F3460]">{sub.email}</td>
                  <td className="px-6 py-3 text-slate-600">{sub.fullName || '—'}</td>
                  <td className="px-6 py-3">
                    <span className={sub.status === 'actif' ? 'text-[#1B6B4A] font-medium' : 'text-slate-500'}>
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
  );
}

export function UsersPanel({
  overview,
  currentUserId,
  adminFetch,
  onRefresh,
  notify,
}: HelperProps) {
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('editor');
  const [inviting, setInviting] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('editor');

  const [issuedInvite, setIssuedInvite] = useState<{
    email: string;
    link: string;
    token: string;
  } | null>(null);
  const [issuedReset, setIssuedReset] = useState<{ email: string; token: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [editingPermsUserId, setEditingPermsUserId] = useState<string | null>(null);
  const [permsDraft, setPermsDraft] = useState<SocialPermissions | null>(null);
  const [savingPerms, setSavingPerms] = useState(false);

  const openPermsEditor = (u: AdminUserPublic) => {
    if (editingPermsUserId === u.id) {
      setEditingPermsUserId(null);
      setPermsDraft(null);
      return;
    }
    const defaultsByRole: Record<UserRole, SocialPermissions> = {
      super_admin: {
        canConnectAccounts: true,
        canPublishDirect: true,
        canScheduleOrSubmit: true,
        canManagePermissions: true,
        canViewAllHistory: true,
        allowedSocialAccountIds: 'all',
      },
      admin: {
        canConnectAccounts: true,
        canPublishDirect: true,
        canScheduleOrSubmit: true,
        canManagePermissions: false,
        canViewAllHistory: true,
        allowedSocialAccountIds: 'all',
      },
      comm_manager: {
        canConnectAccounts: false,
        canPublishDirect: false,
        canScheduleOrSubmit: true,
        canManagePermissions: false,
        canViewAllHistory: true,
        allowedSocialAccountIds: 'all',
      },
      editor: {
        canConnectAccounts: false,
        canPublishDirect: false,
        canScheduleOrSubmit: true,
        canManagePermissions: false,
        canViewAllHistory: false,
        allowedSocialAccountIds: 'all',
      },
    };
    setEditingPermsUserId(u.id);
    setPermsDraft(u.socialPermissions ? { ...u.socialPermissions } : { ...defaultsByRole[u.role] });
  };

  const saveUserSocialPerms = async (userId: string) => {
    if (!permsDraft) return;
    setSavingPerms(true);
    try {
      const res = await adminFetch(`/api/admin/users/${userId}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ socialPermissions: permsDraft }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify(json.error || 'Erreur lors de la sauvegarde des permissions.', true);
        return;
      }
      notify('Permissions sociales et accès aux Pages mis à jour.');
      setEditingPermsUserId(null);
      setPermsDraft(null);
      await onRefresh();
    } finally {
      setSavingPerms(false);
    }
  };

  const buildAbsoluteInviteLink = (invitePath: string) => {
    if (typeof window === 'undefined') return invitePath;
    return `${window.location.origin}${invitePath}`;
  };

  const sendInvite = async (e: FormEvent) => {
    e.preventDefault();
    setInviting(true);
    try {
      const res = await adminFetch('/api/admin/users/invite', {
        method: 'POST',
        body: JSON.stringify({
          fullName: inviteName,
          email: inviteEmail,
          role: inviteRole,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        email?: string;
        invitePath?: string;
        inviteToken?: string;
      };
      if (!res.ok || !json.invitePath || !json.inviteToken) {
        notify(json.error || "Impossible de générer le lien d'invitation.", true);
        return;
      }
      const link = buildAbsoluteInviteLink(json.invitePath);
      setIssuedInvite({
        email: json.email || inviteEmail,
        link,
        token: json.inviteToken,
      });
      setInviteName('');
      setInviteEmail('');
      notify("Lien d'invitation généré (valable 30 jours pour l'activation, puis accès permanent).");
      await onRefresh();
    } finally {
      setInviting(false);
    }
  };

  const approveUser = async (userId: string, selectedRole: UserRole) => {
    const res = await adminFetch(`/api/admin/users/${userId}/approve`, {
      method: 'POST',
      body: JSON.stringify({ role: selectedRole }),
    });
    const json = (await res.json()) as {
      error?: string;
      email?: string;
      invitePath?: string;
      inviteToken?: string;
    };
    if (!res.ok || !json.invitePath || !json.inviteToken) {
      notify(json.error || "Erreur lors de l'approbation.", true);
      return;
    }
    const link = buildAbsoluteInviteLink(json.invitePath);
    setIssuedInvite({
      email: json.email || '',
      link,
      token: json.inviteToken,
    });
    notify("Accès approuvé ! Envoyez ce lien d'activation au membre du personnel.");
    await onRefresh();
  };

  const createUser = async (e: FormEvent) => {
    e.preventDefault();
    const res = await adminFetch('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify({ fullName, email, password, role }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify(json.error || 'Erreur création utilisateur.', true);
      return;
    }
    setFullName('');
    setEmail('');
    setPassword('');
    notify('Compte utilisateur créé.');
    await onRefresh();
  };

  const copyInviteLink = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(true);
      notify("Lien d'invitation copié.");
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      notify('Copie manuelle disponible dans le champ ci-dessous.');
    }
  };

  const pendingUsers = overview.users.filter((u) => u.approvalStatus === 'pending_approval');
  const staffUsers = overview.users.filter((u) => u.approvalStatus !== 'pending_approval');

  return (
    <div className="space-y-6">
      {/* 1. Generate & Send Invitation Link */}
      <form onSubmit={sendInvite} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="font-serif text-lg font-semibold text-[#0F3460] flex items-center gap-2">
            <Link2 className="w-5 h-5 text-[#1B6B4A]" />
            Inviter un personnel par lien sécurisé (Super Admin)
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Générez un lien personnel d’activation (valable 30 jours) à envoyer à un membre de l’équipe. Une fois activé, son accès reste permanent jusqu’à ce que vous le déconnectiez ou le désactiviez ici.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            placeholder="Nom complet du collaborateur *"
            value={inviteName}
            onChange={(e) => setInviteName(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="email"
            required
            placeholder="Adresse email professionnelle *"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as UserRole)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="editor">Éditeur</option>
            <option value="comm_manager">Responsable communication</option>
            <option value="admin">Administrateur</option>
            <option value="super_admin">Super administrateur</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={inviting}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1B6B4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#15573C] cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          {inviting ? 'Génération...' : "Générer et envoyer un lien d'invitation"}
        </button>
      </form>

      {/* Generated Invite Link Banner */}
      {issuedInvite && (
        <div className="bg-[#E8F3EE] border border-[#1B6B4A]/30 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-sm text-[#0F3460]">
                Lien personnel d’activation prêt pour {issuedInvite.email} (valable 30 jours)
              </p>
              <p className="text-xs text-slate-600">
                Transmettez ce lien au collaborateur par email ou WhatsApp pour qu’il active son accès permanent.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIssuedInvite(null)}
              className="text-xs text-slate-600 hover:text-[#0F3460] cursor-pointer"
            >
              Fermer
            </button>
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <input
              type="text"
              readOnly
              value={issuedInvite.link}
              className="flex-1 min-w-0 font-mono text-xs bg-white border border-slate-200 rounded-lg px-3 py-2 select-all"
            />
            <button
              type="button"
              onClick={() => copyInviteLink(issuedInvite.link)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F3460] px-3 py-2 text-xs font-semibold text-white cursor-pointer shrink-0"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedLink ? 'Copié' : 'Copier le lien'}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                `Bonjour, voici votre lien d'invitation sécurisé pour accéder à l'administration OSEF-RDC : ${issuedInvite.link}`,
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-[#1B6B4A] bg-white px-3 py-2 text-xs font-semibold text-[#1B6B4A] hover:bg-[#1B6B4A]/5 shrink-0"
            >
              WhatsApp
            </a>
            <a
              href={`mailto:${encodeURIComponent(issuedInvite.email)}?subject=${encodeURIComponent(
                'Invitation Administration OSEF-RDC',
              )}&body=${encodeURIComponent(
                `Bonjour,\n\nLe Super Administrateur d'OSEF-RDC a approuvé votre accès. Cliquez sur ce lien pour définir votre mot de passe et accéder au tableau de bord :\n\n${issuedInvite.link}\n\n(Lien d'activation valable 30 jours — votre compte reste ensuite actif en permanence)`,
              )}`}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F3460] hover:bg-slate-50 shrink-0"
            >
              <Mail className="w-3.5 h-3.5" />
              Email
            </a>
          </div>
        </div>
      )}

      {/* 2. Pending Access Requests Awaiting Super Admin Approval */}
      {pendingUsers.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-300/70 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-amber-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-base font-semibold text-[#0F3460]">
                Demandes d’accès en attente d’approbation ({pendingUsers.length})
              </h3>
              <p className="text-xs text-slate-600">
                Ces membres du personnel ont demandé un accès depuis la page de connexion. Approuvez ou refusez leur demande.
              </p>
            </div>
          </div>
          <div className="divide-y divide-amber-200/70">
            {pendingUsers.map((u) => (
              <div
                key={u.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white/80"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold text-sm text-[#0F3460]">{u.fullName}</p>
                  <p className="text-xs text-slate-600">{u.email}</p>
                  {u.requestNote && (
                    <p className="text-xs text-slate-500 italic">Motif / Poste : {u.requestNote}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    defaultValue={u.role}
                    id={`approve-role-${u.id}`}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="editor">Éditeur</option>
                    <option value="comm_manager">Responsable communication</option>
                    <option value="admin">Administrateur</option>
                    <option value="super_admin">Super administrateur</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const selectEl = document.getElementById(
                        `approve-role-${u.id}`,
                      ) as HTMLSelectElement | null;
                      const chosenRole = (selectEl?.value as UserRole) || u.role;
                      void approveUser(u.id, chosenRole);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B6B4A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#15573C] cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Approuver & envoyer lien
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await adminFetch(`/api/admin/users/${u.id}`, { method: 'DELETE' });
                      if (res.ok) {
                        notify('Demande refusée et supprimée.');
                        await onRefresh();
                      }
                    }}
                    className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    Refuser
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Direct Account Creation (Optional) */}
      <form onSubmit={createUser} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h3 className="font-serif text-base font-semibold text-[#0F3460]">
          Ou créer un compte actif immédiatement avec mot de passe
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            required
            placeholder="Nom complet *"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="email"
            required
            placeholder="Email *"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Mot de passe (8+ car.) *"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="editor">Éditeur</option>
            <option value="comm_manager">Responsable communication</option>
            <option value="admin">Administrateur</option>
            <option value="super_admin">Super administrateur</option>
          </select>
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F3460] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Créer le compte
        </button>
      </form>

      {issuedReset && (
        <div className="bg-[#E8F3EE] border border-[#1B6B4A]/25 rounded-xl p-5 space-y-1 text-sm">
          <p className="font-semibold text-[#0F3460]">
            Jeton temporaire de réinitialisation généré pour {issuedReset.email} (valable 30 min) :
          </p>
          <p className="font-mono text-xs bg-white border border-slate-200 rounded px-3 py-2 select-all">
            {issuedReset.token}
          </p>
        </div>
      )}

      {/* 4. Registered Staff List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="font-serif text-base font-semibold text-[#0F3460]">
            Personnel & Comptes enregistrés ({staffUsers.length})
          </h3>
        </div>
        <div className="divide-y divide-slate-200">
          {staffUsers.map((u) => {
            const isEditingPerms = editingPermsUserId === u.id && permsDraft;
            const orgAccounts = overview.socialAccounts || [];
            return (
              <div key={u.id} className="px-6 py-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-sm text-[#0F3460]">{u.fullName}</p>
                    <p className="text-xs text-slate-500">
                      {u.email} ·{' '}
                      {u.approvalStatus === 'invited'
                        ? 'Lien envoyé (en attente d’activation)'
                        : u.active
                          ? 'Actif (permanent)'
                          : 'Désactivé'}
                      {typeof u.activeSessionsCount === 'number' && u.activeSessionsCount > 0 && (
                        <>
                          {' '}
                          ·{' '}
                          <span className="text-[#0F3460] font-medium">
                            {u.activeSessionsCount} session{u.activeSessionsCount > 1 ? 's' : ''} active{u.activeSessionsCount > 1 ? 's' : ''}
                          </span>
                        </>
                      )}
                      {u.socialPermissions && u.role !== 'super_admin' && (
                        <>
                          {' '}
                          ·{' '}
                          <span className="text-[#1B6B4A] font-medium">
                            {u.socialPermissions.canPublishDirect
                              ? 'Publication directe'
                              : 'Validation requise'}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={u.role}
                      onChange={async (e) => {
                        await adminFetch(`/api/admin/users/${u.id}`, {
                          method: 'PUT',
                          body: JSON.stringify({ role: e.target.value }),
                        });
                        notify('Rôle mis à jour.');
                        await onRefresh();
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="super_admin">Super administrateur</option>
                      <option value="admin">Administrateur</option>
                      <option value="comm_manager">Responsable communication</option>
                      <option value="editor">Éditeur</option>
                    </select>
                    {u.role !== 'super_admin' && (
                      <button
                        type="button"
                        onClick={() => openPermsEditor(u)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#0F3460]/30 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F3460] hover:bg-slate-50 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-[#1B6B4A]" />
                        Droits sociaux
                        {isEditingPerms ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => approveUser(u.id, u.role)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#1B6B4A]/40 px-2.5 py-1.5 text-xs text-[#1B6B4A] hover:bg-[#E8F3EE] cursor-pointer"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      Envoyer lien
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminFetch(`/api/admin/users/${u.id}/issue-reset-token`, {
                          method: 'POST',
                        });
                        const json = (await res.json()) as { email?: string; resetToken?: string };
                        if (res.ok && json.resetToken) {
                          setIssuedReset({ email: json.email || u.email, token: json.resetToken });
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      Réinitialiser MDP
                    </button>
                    {u.id !== currentUserId && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await adminFetch(`/api/admin/users/${u.id}/disconnect`, {
                            method: 'POST',
                          });
                          const json = (await res.json().catch(() => ({}))) as {
                            message?: string;
                            error?: string;
                          };
                          if (!res.ok) {
                            notify(json.error || 'Impossible de déconnecter cet utilisateur.', true);
                            return;
                          }
                          notify(json.message || `${u.fullName} a été déconnecté(e) immédiatement.`);
                          await onRefresh();
                        }}
                        title="Déconnecter immédiatement toutes les sessions ouvertes de cet administrateur"
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Déconnecter
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminFetch(`/api/admin/users/${u.id}`, {
                          method: 'PUT',
                          body: JSON.stringify({ active: !u.active }),
                        });
                        if (res.ok) {
                          notify(
                            u.active
                              ? `${u.fullName} a été désactivé(e) et déconnecté(e).`
                              : `${u.fullName} est maintenant actif(ve).`,
                          );
                        }
                        await onRefresh();
                      }}
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs cursor-pointer"
                    >
                      {u.active ? 'Désactiver' : 'Activer'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminFetch(`/api/admin/users/${u.id}`, { method: 'DELETE' });
                        if (!res.ok) {
                          const err = (await res.json()) as { error?: string };
                          notify(err.error || 'Suppression refusée.', true);
                          return;
                        }
                        await onRefresh();
                      }}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isEditingPerms && permsDraft && (
                  <div className="rounded-xl border border-[#1B6B4A]/25 bg-[#F8FAFC] p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#0F3460]">
                        Autorisations réseaux sociaux pour {u.fullName}
                      </p>
                      <span className="text-[11px] text-slate-500">
                        Retirer un droit ne supprime jamais les comptes officiels OSEF-RDC
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={permsDraft.canConnectAccounts}
                          onChange={(e) =>
                            setPermsDraft({ ...permsDraft, canConnectAccounts: e.target.checked })
                          }
                          className="h-4 w-4 rounded border-slate-300"
                        />
                        <span>Connecter des comptes sociaux</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={permsDraft.canPublishDirect}
                          onChange={(e) =>
                            setPermsDraft({ ...permsDraft, canPublishDirect: e.target.checked })
                          }
                          className="h-4 w-4 rounded border-slate-300"
                        />
                        <span>Publier directement (articles &amp; réseaux)</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={permsDraft.canScheduleOrSubmit}
                          onChange={(e) =>
                            setPermsDraft({ ...permsDraft, canScheduleOrSubmit: e.target.checked })
                          }
                          className="h-4 w-4 rounded border-slate-300"
                        />
                        <span>Préparer &amp; soumettre pour validation</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={permsDraft.canViewAllHistory}
                          onChange={(e) =>
                            setPermsDraft({ ...permsDraft, canViewAllHistory: e.target.checked })
                          }
                          className="h-4 w-4 rounded border-slate-300"
                        />
                        <span>Consulter tout l’historique org.</span>
                      </label>
                    </div>

                    <div className="border-t border-slate-200 pt-3 space-y-2 text-xs">
                      <p className="font-medium text-slate-700">Pages et réseaux sociaux autorisés :</p>
                      <div className="flex flex-wrap items-center gap-4">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name={`scope-${u.id}`}
                            checked={permsDraft.allowedSocialAccountIds === 'all'}
                            onChange={() =>
                              setPermsDraft({ ...permsDraft, allowedSocialAccountIds: 'all' })
                            }
                          />
                          <span>Tous les comptes officiels de l’organisation</span>
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name={`scope-${u.id}`}
                            checked={Array.isArray(permsDraft.allowedSocialAccountIds)}
                            onChange={() =>
                              setPermsDraft({
                                ...permsDraft,
                                allowedSocialAccountIds: orgAccounts.map((a) => a.id),
                              })
                            }
                          />
                          <span>Sélection personnalisée de Pages</span>
                        </label>
                      </div>

                      {Array.isArray(permsDraft.allowedSocialAccountIds) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2">
                          {orgAccounts.length === 0 ? (
                            <p className="text-slate-500">Aucun compte social connecté pour l’instant.</p>
                          ) : (
                            orgAccounts.map((acc) => {
                              const selectedIds = Array.isArray(permsDraft.allowedSocialAccountIds)
                                ? permsDraft.allowedSocialAccountIds
                                : [];
                              const checked = selectedIds.includes(acc.id);
                              return (
                                <label
                                  key={acc.id}
                                  className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      const next = e.target.checked
                                        ? [...selectedIds, acc.id]
                                        : selectedIds.filter((id) => id !== acc.id);
                                      setPermsDraft({ ...permsDraft, allowedSocialAccountIds: next });
                                    }}
                                  />
                                  <span className="truncate font-medium text-[#0F3460]">
                                    {acc.accountName} ({acc.platform})
                                  </span>
                                </label>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPermsUserId(null);
                          setPermsDraft(null);
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        disabled={savingPerms}
                        onClick={() => saveUserSocialPerms(u.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B6B4A] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#15573C] cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {savingPerms ? 'Enregistrement...' : 'Enregistrer les permissions'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
