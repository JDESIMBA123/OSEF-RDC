import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ExternalLink, Handshake } from 'lucide-react';
import { SafeImage } from './SafeImage';
import type { PartnerCategory, PartnerItem } from '../types/osef';

const CATEGORY_LABELS: Record<PartnerCategory, string> = {
  institutionnel: 'Partenaire institutionnel',
  technique: 'Partenaire technique',
  financier: 'Partenaire financier',
  onu_international: 'Agence ONU / Internationale',
  societe_civile: 'Société civile',
};

function getItemsPerView() {
  if (typeof window === 'undefined') return 3;
  if (window.innerWidth < 640) return 1;
  if (window.innerWidth < 1024) return 2;
  return 3;
}

export function PartnersSlideshow({ partners }: { partners: PartnerItem[] }) {
  const [itemsPerView, setItemsPerView] = useState<number>(getItemsPerView);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const onResize = () => {
      setItemsPerView(getItemsPerView());
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const maxIndex = Math.max(0, partners.length - itemsPerView);

  useEffect(() => {
    setCurrentIndex((prev) => Math.min(prev, maxIndex));
  }, [maxIndex]);

  useEffect(() => {
    if (paused || partners.length <= itemsPerView) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev >= maxIndex ? 0 : prev + 1));
    }, 3000);

    return () => window.clearInterval(timer);
  }, [paused, partners.length, itemsPerView, maxIndex]);

  if (partners.length === 0) {
    return (
      <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-6 text-sm text-slate-600 flex items-center gap-3">
        <Handshake className="w-5 h-5 text-[#0F3460] shrink-0" />
        <span>
          Aucun partenaire publié pour le moment. Les partenaires enregistrés dans l’espace d’administration apparaîtront ici.
        </span>
      </div>
    );
  }

  const goPrev = () => {
    setCurrentIndex((prev) => (prev <= 0 ? maxIndex : prev - 1));
  };

  const goNext = () => {
    setCurrentIndex((prev) => (prev >= maxIndex ? 0 : prev + 1));
  };

  const stepCount = maxIndex + 1;

  return (
    <div
      className="space-y-4"
      role="region"
      aria-roledescription="carousel"
      aria-label="Diaporama des partenaires et collaborateurs"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="relative overflow-hidden">
        <div
          className="flex transition-transform duration-700 ease-out"
          style={{
            transform: `translate3d(-${(currentIndex * 100) / itemsPerView}%, 0, 0)`,
          }}
        >
          {partners.map((p) => (
            <div
              key={p.id}
              className="shrink-0 px-2"
              style={{ width: `${100 / itemsPerView}%` }}
            >
              <Link
                to="/partenaires"
                className="group h-full bg-[#F8FAFC] border border-slate-200 rounded-xl p-5 flex items-center gap-4 hover:border-[#0F3460]/40 hover:bg-white transition-colors"
              >
                {p.logoUrl ? (
                  <div className="h-16 w-16 rounded-xl bg-white border border-slate-200 p-2 flex items-center justify-center shrink-0 overflow-hidden">
                    <SafeImage
                      src={p.logoUrl}
                      alt={`Logo ${p.name}`}
                      className="max-h-full max-w-full object-contain"
                      fallbackTitle={p.name}
                    />
                  </div>
                ) : (
                  <div className="h-16 w-16 rounded-xl bg-[#0F3460]/8 border border-slate-200 flex items-center justify-center shrink-0">
                    <Handshake className="w-7 h-7 text-[#0F3460]" />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[11px] font-medium text-[#1B6B4A] truncate">
                    {CATEGORY_LABELS[p.category] || 'Partenaire'}
                  </p>
                  <h3 className="font-serif text-base font-semibold text-[#0F3460] group-hover:text-[#1B6B4A] truncate transition-colors">
                    {p.name}
                  </h3>
                  {p.description ? (
                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {p.description}
                    </p>
                  ) : (
                    p.websiteUrl && (
                      <p className="inline-flex items-center gap-1 text-xs text-slate-500 truncate">
                        <span>Voir la fiche</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </p>
                    )
                  )}
                </div>
              </Link>
            </div>
          ))}
        </div>
      </div>

      {stepCount > 1 && (
        <div className="flex items-center justify-between gap-4 pt-1">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Diapositives partenaires">
            {Array.from({ length: stepCount }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={currentIndex === idx}
                aria-label={`Diapositive ${idx + 1} sur ${stepCount}`}
                onClick={() => setCurrentIndex(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  currentIndex === idx
                    ? 'w-6 bg-[#0F3460]'
                    : 'w-2 bg-slate-300 hover:bg-slate-400'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={goPrev}
              aria-label="Partenaire précédent"
              className="h-8 w-8 rounded-lg border border-slate-200 bg-white text-[#0F3460] hover:bg-slate-50 inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Partenaire suivant"
              className="h-8 w-8 rounded-lg border border-slate-200 bg-white text-[#0F3460] hover:bg-slate-50 inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
