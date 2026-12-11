import { useMemo, useState } from 'react';
import { Images, Play, X } from 'lucide-react';
import { PublicLayout } from '../components/Layout';
import { PageHeroBanner } from '../components/PageHeroBanner';
import { SafeImage } from '../components/SafeImage';
import { SeoHead } from '../components/SeoHead';
import { useSiteData } from '../context/SiteContext';
import type { GalleryActivityType, GalleryItem } from '../types/osef';

const ACTIVITY_LABELS: Record<'all' | GalleryActivityType, string> = {
  all: 'Toutes les activités',
  terrain: 'Terrain',
  formation: 'Formations',
  sensibilisation: 'Sensibilisations',
  institutionnel: 'Événements institutionnels',
};

export function GalleryPage() {
  const { data } = useSiteData();
  const [activityFilter, setActivityFilter] = useState<'all' | GalleryActivityType>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [selectedMedia, setSelectedMedia] = useState<GalleryItem | null>(null);

  const gallery = data?.gallery || [];
  const projects = data?.projects || [];

  const filtered = useMemo(() => {
    return gallery.filter((item) => {
      if (activityFilter !== 'all' && item.activityType !== activityFilter) return false;
      if (projectFilter !== 'all' && item.projectId !== projectFilter) return false;
      return true;
    });
  }, [gallery, activityFilter, projectFilter]);

  return (
    <PublicLayout overlayHeader>
      <SeoHead
        title="Galerie d'activités — OSEF-RDC"
        description="Photos et vidéos des activités de terrain, formations, sensibilisations et événements institutionnels d'OSEF-RDC."
      />

      <PageHeroBanner
        kicker="Archives visuelles"
        title="Galerie d’activités"
        description="Photographies et vidéos documentant les activités de terrain, ateliers de formation, campagnes de sensibilisation et rencontres institutionnelles."
        imageUrl="/src/assets/images/osef-official/encadrement-jeunes.jpg"
        imageAlt="Encadrement des jeunes par OSEF-RDC"
      />

      <section className="py-12 lg:py-16 bg-[#F8FAFC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
              {(Object.keys(ACTIVITY_LABELS) as Array<'all' | GalleryActivityType>).map((act) => (
                <button
                  key={act}
                  type="button"
                  onClick={() => setActivityFilter(act)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activityFilter === act
                      ? 'bg-white text-[#0F3460] shadow-sm'
                      : 'text-slate-600 hover:text-[#0F3460]'
                  }`}
                >
                  {ACTIVITY_LABELS[act]}
                </button>
              ))}
            </div>

            <select
              aria-label="Filtrer par projet"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#0F3460] focus:outline-none"
            >
              <option value="all">Tous les projets</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          {filtered.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedMedia(item)}
                  className="text-left group bg-white border border-slate-200 rounded-xl overflow-hidden hover:border-[#0F3460]/40 transition-colors cursor-pointer"
                >
                  <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                    {item.mediaType === 'video' ? (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-[#0F3460]/10 text-[#0F3460] gap-2">
                        <Play className="w-10 h-10" />
                        <span className="text-xs font-semibold">Lire la vidéo</span>
                      </div>
                    ) : (
                      <SafeImage
                        src={item.mediaUrl}
                        alt={item.title}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                        fallbackTitle={item.title}
                      />
                    )}
                  </div>
                  <div className="p-5 space-y-1.5">
                    <p className="text-xs text-slate-500">
                      <span>{ACTIVITY_LABELS[item.activityType]}</span>
                      {item.location && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{item.location}</span>
                        </>
                      )}
                    </p>
                    <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
                      {item.title}
                    </h2>
                    {item.description && (
                      <p className="text-xs text-slate-600 line-clamp-2">{item.description}</p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto space-y-4">
              <Images className="w-10 h-10 text-[#0F3460]/70 mx-auto" />
              <h2 className="font-serif text-2xl font-semibold text-[#0F3460]">
                Galerie prête pour publication
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Aucun média n’est encore publié pour ces critères. Les photos et vidéos des activités de terrain sont ajoutées et gérées dans le back-office dans le strict respect de la confidentialité et de la dignité des bénéficiaires.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Lightbox Modal */}
      {selectedMedia && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedMedia.title}
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-xl max-w-3xl w-full overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <h3 className="font-serif text-lg font-semibold text-[#0F3460]">
                {selectedMedia.title}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedMedia(null)}
                aria-label="Fermer l'aperçu"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-slate-900 max-h-[65vh] flex items-center justify-center">
              {selectedMedia.mediaType === 'video' ? (
                <video
                  src={selectedMedia.mediaUrl}
                  controls
                  className="max-h-[65vh] w-full"
                />
              ) : (
                <SafeImage
                  src={selectedMedia.mediaUrl}
                  alt={selectedMedia.title}
                  className="max-h-[65vh] w-auto object-contain"
                  fallbackTitle={selectedMedia.title}
                />
              )}
            </div>
            {selectedMedia.description && (
              <div className="p-5 text-sm text-slate-600 border-t border-slate-200">
                {selectedMedia.description}
              </div>
            )}
          </div>
        </div>
      )}
    </PublicLayout>
  );
}
