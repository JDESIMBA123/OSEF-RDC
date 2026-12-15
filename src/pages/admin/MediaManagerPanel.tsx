import { useCallback, useEffect, useMemo, useState, type DragEvent, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  Images,
  Newspaper,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { SafeImage } from '../../components/SafeImage';
import { autoOptimizeImageFile } from '../../utils/imageOptimizer';
import type {
  GalleryActivityType,
  GalleryItem,
  MediaLibraryAsset,
  UserRole,
} from '../../types/osef';
import type { AdminOverviewPayload } from './AdminOperationsPanels';
import { MediaPickerModal } from './MediaPickerModal';

interface MediaManagerPanelProps {
  overview: AdminOverviewPayload;
  userRole: UserRole;
  adminFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onUploadFile: (file: File) => Promise<string | null>;
  onRefresh: () => Promise<void>;
  notify: (msg: string, isError?: boolean) => void;
  onCreateArticleFromMedia?: (payload: {
    title: string;
    excerpt: string;
    imageUrl: string;
  }) => void;
}

type MediaSubTab = 'galerie' | 'bibliotheque' | 'documents';

const ACTIVITY_LABELS: Record<'all' | GalleryActivityType, string> = {
  all: 'Toutes',
  terrain: 'Terrain',
  formation: 'Formation',
  sensibilisation: 'Sensibilisation',
  institutionnel: 'Institutionnel',
};

const SOURCE_LABELS: Record<'all' | MediaLibraryAsset['source'], string> = {
  all: 'Toutes les sources',
  officiel: 'Photos officielles OSEF-RDC',
  institutionnel: 'Visuels institutionnels',
  importe: 'Médias importés',
};

export function MediaManagerPanel({
  overview,
  userRole,
  adminFetch,
  onUploadFile,
  onRefresh,
  notify,
  onCreateArticleFromMedia,
}: MediaManagerPanelProps) {
  const [subTab, setSubTab] = useState<MediaSubTab>('galerie');
  const [libraryAssets, setLibraryAssets] = useState<MediaLibraryAsset[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(false);

  // Gallery filters & picker
  const [galleryFilter, setGalleryFilter] = useState<'all' | GalleryActivityType>('all');
  const [gallerySearch, setGallerySearch] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<GalleryItem | null>(null);

  // Add to gallery form
  const [gTitle, setGTitle] = useState('');
  const [gType, setGType] = useState<'photo' | 'video'>('photo');
  const [gUrl, setGUrl] = useState('');
  const [gActivity, setGActivity] = useState<GalleryActivityType>('terrain');
  const [gProjectId, setGProjectId] = useState('');
  const [gLocation, setGLocation] = useState('Sud-Kivu');
  const [gDesc, setGDesc] = useState('');

  // Library filters & drag-drop
  const [sourceFilter, setSourceFilter] = useState<'all' | MediaLibraryAsset['source']>('all');
  const [libSearch, setLibSearch] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [batchUploading, setBatchUploading] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  // Documents form
  const [dTitle, setDTitle] = useState('');
  const [dUrl, setDUrl] = useState('');
  const [dCategory, setDCategory] = useState('Rapport institutionnel');

  const canDeleteLibraryFiles = userRole === 'super_admin' || userRole === 'admin';
  const canDeleteGalleryOrDocs =
    userRole === 'super_admin' || userRole === 'admin' || userRole === 'comm_manager';

  const loadLibrary = useCallback(async () => {
    setLoadingLibrary(true);
    try {
      const res = await adminFetch('/api/admin/media-library');
      if (res.ok) {
        const json = (await res.json()) as { assets?: MediaLibraryAsset[] };
        setLibraryAssets(json.assets || []);
      }
    } finally {
      setLoadingLibrary(false);
    }
  }, [adminFetch]);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary, overview.gallery.length, overview.documents.length]);

  const filteredGallery = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    return overview.gallery.filter((g) => {
      if (galleryFilter !== 'all' && g.activityType !== galleryFilter) return false;
      if (q) {
        return (
          g.title.toLowerCase().includes(q) ||
          (g.location || '').toLowerCase().includes(q) ||
          g.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [overview.gallery, galleryFilter, gallerySearch]);

  const filteredLibrary = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    return libraryAssets.filter((a) => {
      if (sourceFilter !== 'all' && a.source !== sourceFilter) return false;
      if (q) {
        return (
          a.fileName.toLowerCase().includes(q) ||
          a.usages.some((u) => u.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [libraryAssets, sourceFilter, libSearch]);

  const handleBatchFiles = async (files: FileList | File[]) => {
    const validFiles = Array.from(files).filter((f) =>
      /\.(png|jpe?g|webp)$/i.test(f.name),
    );
    if (validFiles.length === 0) {
      notify('Sélectionnez des images PNG, JPG ou WEBP.', true);
      return;
    }
    setBatchUploading(true);
    let successCount = 0;
    try {
      for (const file of validFiles) {
        const optimized = await autoOptimizeImageFile(file);
        const url = await onUploadFile(optimized);
        if (url) successCount += 1;
      }
      if (successCount > 0) {
        notify(`${successCount} photo(s) redimensionnée(s) et ajoutée(s) à la médiathèque.`);
        await loadLibrary();
      }
    } finally {
      setBatchUploading(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleBatchFiles(e.dataTransfer.files);
    }
  };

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
    setGDesc('');
    notify('Activité ajoutée à la galerie publique.');
    await onRefresh();
  };

  const saveEditMedia = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    const res = await adminFetch(`/api/admin/gallery/${editingItem.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        title: editingItem.title,
        description: editingItem.description,
        mediaType: editingItem.mediaType,
        mediaUrl: editingItem.mediaUrl,
        activityType: editingItem.activityType,
        location: editingItem.location || '',
        projectId: editingItem.projectId || '',
        published: editingItem.published,
      }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify(json.error || 'Erreur lors de la modification.', true);
      return;
    }
    setEditingItem(null);
    notify('Activité mise à jour.');
    await onRefresh();
  };

  const reorderItem = async (id: string, direction: 'up' | 'down' | 'top') => {
    const res = await adminFetch('/api/admin/gallery/reorder', {
      method: 'PUT',
      body: JSON.stringify({ id, direction }),
    });
    if (res.ok) {
      notify('Ordre de la galerie mis à jour.');
      await onRefresh();
    }
  };

  const togglePublish = async (item: GalleryItem) => {
    const res = await adminFetch(`/api/admin/gallery/${item.id}`, {
      method: 'PUT',
      body: JSON.stringify({ published: !item.published }),
    });
    if (res.ok) {
      notify(item.published ? 'Photo masquée du site public.' : 'Photo publiée sur le site public.');
      await onRefresh();
    }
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

  const copyAssetUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      notify('Lien du média copié.');
      setTimeout(() => setCopiedUrl(null), 2000);
    } catch {
      notify('Copie manuelle : ' + url);
    }
  };

  const formatTitleFromFile = (fileName: string) =>
    fileName
      .replace(/\.(png|jpe?g|webp)$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

  const homeFeaturedIds = new Set(
    overview.gallery.filter((g) => g.published).slice(0, 4).map((g) => g.id),
  );

  return (
    <div className="space-y-6">
      {/* Top Sub-Navigation & Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setSubTab('galerie')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'galerie'
                ? 'bg-white text-[#0F3460] shadow-xs'
                : 'text-slate-600 hover:text-[#0F3460]'
            }`}
          >
            <Images className="w-3.5 h-3.5" />
            Galerie d’activités ({overview.gallery.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('bibliotheque')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'bibliotheque'
                ? 'bg-white text-[#0F3460] shadow-xs'
                : 'text-slate-600 hover:text-[#0F3460]'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Médiathèque & Photos récupérées ({libraryAssets.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('documents')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'documents'
                ? 'bg-white text-[#0F3460] shadow-xs'
                : 'text-slate-600 hover:text-[#0F3460]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Documents PDF ({overview.documents.length})
          </button>
        </div>

        <p className="text-xs text-slate-500">
          Les 4 premières photos publiées de la galerie s’affichent directement sur la page d’accueil.
        </p>
      </div>

      {/* SUBTAB 1: GALERIE D'ACTIVITES */}
      {subTab === 'galerie' && (
        <div className="space-y-6">
          {/* Edit Modal / Inline Panel if editingItem */}
          {editingItem && (
            <form
              onSubmit={saveEditMedia}
              className="bg-[#E8F3EE]/60 border border-[#1B6B4A]/30 rounded-xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
                  Modifier l’activité : {editingItem.title}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="text-xs font-medium text-slate-600 hover:text-[#0F3460] cursor-pointer"
                >
                  Annuler
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <input
                  type="text"
                  required
                  value={editingItem.title}
                  onChange={(e) => setEditingItem({ ...editingItem, title: e.target.value })}
                  placeholder="Titre *"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <select
                  value={editingItem.activityType}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      activityType: e.target.value as GalleryActivityType,
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="terrain">Activité de terrain</option>
                  <option value="formation">Formation</option>
                  <option value="sensibilisation">Sensibilisation</option>
                  <option value="institutionnel">Événement institutionnel</option>
                </select>
                <input
                  type="text"
                  value={editingItem.location || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, location: e.target.value })}
                  placeholder="Localité (ex. Uvira, Sud-Kivu)"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={editingItem.mediaUrl}
                    onChange={(e) => setEditingItem({ ...editingItem, mediaUrl: e.target.value })}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <label className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    Remplacer
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          const url = await onUploadFile(f);
                          if (url) setEditingItem({ ...editingItem, mediaUrl: url });
                        }
                      }}
                    />
                  </label>
                </div>
                <select
                  value={editingItem.projectId || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, projectId: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Aucun projet associé</option>
                  {overview.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={2}
                value={editingItem.description}
                onChange={(e) => setEditingItem({ ...editingItem, description: e.target.value })}
                placeholder="Légende détaillée..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  className="rounded-lg bg-[#1B6B4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#15573C] cursor-pointer"
                >
                  Enregistrer les modifications
                </button>
              </div>
            </form>
          )}

          {/* Add New Gallery Activity Form */}
          <form onSubmit={addMedia} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
                Ajouter une activité ou photo à la galerie
              </h2>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#0F3460]/30 bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F3460] hover:bg-[#0F3460] hover:text-white transition-colors cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Choisir dans la médiathèque
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                required
                placeholder="Titre de l'activité *"
                value={gTitle}
                onChange={(e) => setGTitle(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-1 flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="URL image/vidéo ou importer →"
                  value={gUrl}
                  onChange={(e) => setGUrl(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <label className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        const url = await onUploadFile(f);
                        if (url) {
                          setGUrl(url);
                          await loadLibrary();
                        }
                      }
                    }}
                  />
                </label>
              </div>
              <input
                type="text"
                placeholder="Localité (ex. Uvira, Bukavu)"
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
              placeholder="Légende / description de l'activité"
              value={gDesc}
              onChange={(e) => setGDesc(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />

            <div className="flex flex-wrap items-center justify-between gap-4">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F3460] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0A2545] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Publier dans la galerie
              </button>
              {gUrl && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <SafeImage
                    src={gUrl}
                    alt="Aperçu"
                    className="h-9 w-12 rounded border border-slate-200 object-cover"
                    fallbackTitle="Aperçu"
                  />
                  <span>Aperçu prêt</span>
                </div>
              )}
            </div>
          </form>

          {/* Filter & Visual Gallery Cards */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg w-fit">
                {(Object.keys(ACTIVITY_LABELS) as Array<'all' | GalleryActivityType>).map((act) => (
                  <button
                    key={act}
                    type="button"
                    onClick={() => setGalleryFilter(act)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      galleryFilter === act
                        ? 'bg-white text-[#0F3460] shadow-xs'
                        : 'text-slate-600 hover:text-[#0F3460]'
                    }`}
                  >
                    {ACTIVITY_LABELS[act]}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={gallerySearch}
                  onChange={(e) => setGallerySearch(e.target.value)}
                  placeholder="Rechercher dans la galerie..."
                  className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:border-[#0F3460] focus:outline-none"
                />
              </div>
            </div>

            {filteredGallery.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                Aucune activité ne correspond à ces critères.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredGallery.map((g, idx) => {
                  const isFeaturedOnHome = homeFeaturedIds.has(g.id);
                  return (
                    <article
                      key={g.id}
                      className={`border rounded-xl overflow-hidden flex flex-col justify-between transition-colors ${
                        g.published
                          ? 'border-slate-200 bg-white'
                          : 'border-dashed border-slate-300 bg-slate-50 opacity-85'
                      }`}
                    >
                      <div>
                        <div className="relative aspect-[16/10] bg-slate-100 overflow-hidden">
                          <SafeImage
                            src={g.mediaUrl}
                            alt={g.title}
                            className="w-full h-full object-cover"
                            fallbackTitle={g.title}
                          />
                        </div>
                        <div className="p-4 space-y-2">
                          <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-[#1B6B4A]">
                              {ACTIVITY_LABELS[g.activityType]}
                            </span>
                            {g.location && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{g.location}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className={g.published ? 'text-[#0F3460]' : 'text-amber-700'}>
                              {g.published ? 'Publiée' : 'Masquée'}
                            </span>
                            {isFeaturedOnHome && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-[#D97706]">Accueil</span>
                              </>
                            )}
                          </p>
                          <h3 className="font-serif text-base font-semibold text-[#0F3460]">
                            {g.title}
                          </h3>
                          {g.description && (
                            <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                              {g.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="px-4 py-3 bg-[#F8FAFC] border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => void reorderItem(g.id, 'up')}
                            title="Monter dans la galerie"
                            className="p-1.5 rounded border border-slate-300 bg-white text-slate-600 hover:text-[#0F3460] disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === filteredGallery.length - 1}
                            onClick={() => void reorderItem(g.id, 'down')}
                            title="Descendre dans la galerie"
                            className="p-1.5 rounded border border-slate-300 bg-white text-slate-600 hover:text-[#0F3460] disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingItem(g)}
                            title="Modifier"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white text-xs text-[#0F3460] hover:bg-slate-50 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            Modifier
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          {onCreateArticleFromMedia && (
                            <button
                              type="button"
                              onClick={() =>
                                onCreateArticleFromMedia({
                                  title: g.title,
                                  excerpt: g.description,
                                  imageUrl: g.mediaUrl,
                                })
                              }
                              title="Transformer en article et diffuser sur les réseaux sociaux"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#1B6B4A]/30 bg-[#E8F3EE] text-xs font-medium text-[#1B6B4A] hover:bg-[#1B6B4A] hover:text-white transition-colors cursor-pointer"
                            >
                              <Newspaper className="w-3 h-3" />
                              Article
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void togglePublish(g)}
                            title={g.published ? 'Masquer' : 'Publier'}
                            className="p-1.5 rounded border border-slate-300 bg-white text-slate-600 hover:text-[#0F3460] cursor-pointer"
                          >
                            {g.published ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {canDeleteGalleryOrDocs && (
                            <button
                              type="button"
                              onClick={async () => {
                                await adminFetch(`/api/admin/gallery/${g.id}`, { method: 'DELETE' });
                                notify('Média retiré de la galerie.');
                                await onRefresh();
                              }}
                              title="Supprimer"
                              className="p-1.5 rounded border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 2: MEDIATHEQUE & PHOTOS RECUPEREES */}
      {subTab === 'bibliotheque' && (
        <div className="space-y-6">
          {/* Drag and drop multi-upload zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
              dragActive
                ? 'border-[#1B6B4A] bg-[#E8F3EE]/50'
                : 'border-slate-300 bg-white'
            }`}
          >
            <Upload className="w-7 h-7 text-[#0F3460] mx-auto mb-2" />
            <p className="text-sm font-semibold text-[#0F3460]">
              Glissez-déposez vos nouvelles photographies de terrain ici
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Formats acceptés : JPG, PNG, WEBP (jusqu’à 5 Mo par photo). Vous pourrez ensuite les intégrer en 1 clic à la galerie ou aux publications.
            </p>
            <label className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0F3460] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A2545] cursor-pointer">
              <Plus className="w-4 h-4" />
              {batchUploading ? 'Envoi en cours...' : 'Sélectionner plusieurs photos'}
              <input
                type="file"
                multiple
                accept=".png,.jpg,.jpeg,.webp"
                className="hidden"
                disabled={batchUploading}
                onChange={(e) => {
                  if (e.target.files) {
                    void handleBatchFiles(e.target.files);
                  }
                }}
              />
            </label>
          </div>

          {/* Library Filters & Grid */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg w-fit">
                {(Object.keys(SOURCE_LABELS) as Array<'all' | MediaLibraryAsset['source']>).map(
                  (src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setSourceFilter(src)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        sourceFilter === src
                          ? 'bg-white text-[#0F3460] shadow-xs'
                          : 'text-slate-600 hover:text-[#0F3460]'
                      }`}
                    >
                      {SOURCE_LABELS[src]}
                    </button>
                  ),
                )}
              </div>

              <div className="relative w-full md:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={libSearch}
                  onChange={(e) => setLibSearch(e.target.value)}
                  placeholder="Rechercher un fichier ou usage..."
                  className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:border-[#0F3460] focus:outline-none"
                />
              </div>
            </div>

            {loadingLibrary ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="h-56 bg-slate-100 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : filteredLibrary.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                Aucun fichier trouvé dans la médiathèque.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredLibrary.map((asset) => (
                  <div
                    key={asset.id}
                    className="border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between bg-white"
                  >
                    <div>
                      <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                        <SafeImage
                          src={asset.url}
                          alt={asset.fileName}
                          className="w-full h-full object-cover"
                          fallbackTitle={asset.fileName}
                        />
                      </div>
                      <div className="p-4 space-y-2">
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {asset.source === 'officiel'
                            ? 'Officiel récupéré'
                            : asset.source === 'institutionnel'
                              ? 'Visuel institutionnel'
                              : 'Importé'}
                          {' · '}
                          {asset.extension}
                          {' · '}
                          {Math.max(1, Math.round(asset.sizeBytes / 1024))} Ko
                        </p>
                        <p className="font-semibold text-sm text-[#0F3460] truncate" title={asset.fileName}>
                          {asset.fileName}
                        </p>
                        <p className="text-xs text-slate-600 line-clamp-2">
                          {asset.usages.length > 0
                            ? `Utilisé dans : ${asset.usages.join(' · ')}`
                            : 'Non encore rattaché à un contenu'}
                        </p>
                      </div>
                    </div>

                    <div className="px-4 py-3 bg-[#F8FAFC] border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setGUrl(asset.url);
                            if (!gTitle) setGTitle(formatTitleFromFile(asset.fileName));
                            setSubTab('galerie');
                            notify('Photo pré-chargée dans le formulaire Galerie.');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#0F3460]/25 bg-white text-xs font-semibold text-[#0F3460] hover:bg-[#0F3460] hover:text-white transition-colors cursor-pointer"
                        >
                          <Images className="w-3 h-3" />
                          Galerie
                        </button>
                        {onCreateArticleFromMedia && (
                          <button
                            type="button"
                            onClick={() =>
                              onCreateArticleFromMedia({
                                title: formatTitleFromFile(asset.fileName),
                                excerpt: '',
                                imageUrl: asset.url,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#1B6B4A]/30 bg-[#E8F3EE] text-xs font-semibold text-[#1B6B4A] hover:bg-[#1B6B4A] hover:text-white transition-colors cursor-pointer"
                          >
                            <Newspaper className="w-3 h-3" />
                            Article
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void copyAssetUrl(asset.url)}
                          title="Copier le chemin du fichier"
                          className="p-1.5 rounded border border-slate-300 bg-white text-slate-600 hover:text-[#0F3460] cursor-pointer"
                        >
                          {copiedUrl === asset.url ? (
                            <Check className="w-3.5 h-3.5 text-[#1B6B4A]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        {asset.source === 'importe' && canDeleteLibraryFiles && (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await adminFetch(
                                `/api/admin/media-library/${encodeURIComponent(asset.fileName)}`,
                                { method: 'DELETE' },
                              );
                              if (res.ok) {
                                notify('Fichier supprimé.');
                                await loadLibrary();
                              } else {
                                notify('Suppression impossible.', true);
                              }
                            }}
                            title="Supprimer ce fichier importé"
                            className="p-1.5 rounded border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 3: DOCUMENTS PDF */}
      {subTab === 'documents' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={addDocument}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 h-fit"
          >
            <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
              Ajouter un document PDF
            </h2>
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

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
            <div className="px-5 py-3.5 font-semibold text-sm text-[#0F3460]">
              Documents enregistrés ({overview.documents.length})
            </div>
            {overview.documents.length === 0 ? (
              <p className="p-6 text-xs text-slate-500">Aucun document PDF enregistré.</p>
            ) : (
              overview.documents.map((d) => (
                <div key={d.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F3460] truncate">{d.title}</p>
                    <p className="text-xs text-slate-500">
                      {d.category} · {d.fileType}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void copyAssetUrl(d.fileUrl)}
                      className="p-1.5 border border-slate-300 rounded text-slate-600 hover:text-[#0F3460] cursor-pointer"
                      title="Copier le lien du document"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {canDeleteGalleryOrDocs && (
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
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {pickerOpen && (
        <MediaPickerModal
          title="Sélectionner une photo pour la galerie"
          selectedUrl={gUrl}
          adminFetch={adminFetch}
          onUploadFile={onUploadFile}
          onSelect={(url, asset) => {
            setGUrl(url);
            if (!gTitle && asset) {
              setGTitle(formatTitleFromFile(asset.fileName));
            }
            setPickerOpen(false);
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}
