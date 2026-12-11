import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Search, Upload, X } from 'lucide-react';
import { SafeImage } from '../../components/SafeImage';
import type { MediaLibraryAsset } from '../../types/osef';

interface MediaPickerModalProps {
  title?: string;
  selectedUrl?: string;
  adminFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onUploadFile: (file: File) => Promise<string | null>;
  onSelect: (url: string, asset?: MediaLibraryAsset) => void;
  onClose: () => void;
}

const SOURCE_LABELS: Record<'all' | MediaLibraryAsset['source'], string> = {
  all: 'Tous les médias',
  officiel: 'Photos officielles OSEF-RDC',
  institutionnel: 'Visuels institutionnels',
  importe: 'Médias importés',
};

export function MediaPickerModal({
  title = 'Choisir une image dans la médiathèque',
  selectedUrl,
  adminFetch,
  onUploadFile,
  onSelect,
  onClose,
}: MediaPickerModalProps) {
  const [assets, setAssets] = useState<MediaLibraryAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [sourceFilter, setSourceFilter] = useState<'all' | MediaLibraryAsset['source']>('all');
  const [query, setQuery] = useState('');
  const [uploading, setUploading] = useState(false);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch('/api/admin/media-library');
      if (res.ok) {
        const json = (await res.json()) as { assets?: MediaLibraryAsset[] };
        setAssets(json.assets || []);
      }
    } finally {
      setLoading(false);
    }
  }, [adminFetch]);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets.filter((asset) => {
      if (sourceFilter !== 'all' && asset.source !== sourceFilter) return false;
      if (q) {
        return (
          asset.fileName.toLowerCase().includes(q) ||
          asset.usages.some((u) => u.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [assets, sourceFilter, query]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="font-serif text-lg font-semibold text-[#0F3460]">{title}</h3>
            <p className="text-xs text-slate-500">
              Sélectionnez une photo récupérée, un visuel institutionnel ou importez un nouveau fichier.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la médiathèque"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-3.5 border-b border-slate-200 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 bg-slate-200/70 p-1 rounded-lg">
            {(Object.keys(SOURCE_LABELS) as Array<'all' | MediaLibraryAsset['source']>).map((src) => (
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
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filtrer par nom..."
                className="rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-[#0F3460] focus:outline-none"
              />
            </div>

            <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F3460] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0A2545] cursor-pointer whitespace-nowrap shrink-0">
              <Upload className="w-3.5 h-3.5" />
              {uploading ? 'Envoi...' : 'Importer'}
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                className="hidden"
                disabled={uploading}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  setUploading(true);
                  try {
                    const url = await onUploadFile(f);
                    if (url) {
                      onSelect(url);
                    }
                  } finally {
                    setUploading(false);
                  }
                }}
              />
            </label>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div key={n} className="aspect-[4/3] bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Aucun média ne correspond à ce filtre.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {filtered.map((asset) => {
                const isSelected = selectedUrl === asset.url;
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => onSelect(asset.url, asset)}
                    className={`group text-left rounded-xl border overflow-hidden transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#1B6B4A] ring-2 ring-[#1B6B4A]/30 bg-[#E8F3EE]/40'
                        : 'border-slate-200 bg-white hover:border-[#0F3460]/50'
                    }`}
                  >
                    <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                      <SafeImage
                        src={asset.url}
                        alt={asset.fileName}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                        fallbackTitle={asset.fileName}
                      />
                      {isSelected && (
                        <span className="absolute top-2 right-2 h-6 w-6 rounded-md bg-[#1B6B4A] text-white flex items-center justify-center">
                          <Check className="w-4 h-4" />
                        </span>
                      )}
                    </div>
                    <div className="p-2.5 space-y-0.5">
                      <p className="text-xs font-semibold text-[#0F3460] truncate">{asset.fileName}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums truncate">
                        {asset.extension} · {Math.max(1, Math.round(asset.sizeBytes / 1024))} Ko
                        {asset.usages.length > 0 ? ` · Utilisée (${asset.usages.length})` : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
