import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Handshake } from 'lucide-react';
import { PublicLayout } from '../components/Layout';
import { PageHeroBanner } from '../components/PageHeroBanner';
import { SafeImage } from '../components/SafeImage';
import { SeoHead } from '../components/SeoHead';
import { useSiteData } from '../context/SiteContext';
import type { PartnerCategory } from '../types/osef';

const CATEGORY_LABELS: Record<'all' | PartnerCategory, string> = {
  all: 'Tous',
  institutionnel: 'Institutionnels',
  technique: 'Techniques',
  financier: 'Financiers',
  onu_international: 'ONU & Internationaux',
  societe_civile: 'Société civile',
};

export function PartnersPage() {
  const { data } = useSiteData();
  const [filter, setFilter] = useState<'all' | PartnerCategory>('all');

  const partners = data?.partners || [];
  const filtered =
    filter === 'all' ? partners : partners.filter((p) => p.category === filter);

  return (
    <PublicLayout overlayHeader>
      <SeoHead
        title="Partenaires — OSEF-RDC"
        description="Partenaires institutionnels, techniques, financiers et de la société civile d'OSEF-RDC."
      />

      <PageHeroBanner
        kicker="Alliances & Coopération"
        title="Nos Partenaires"
        description="OSEF-RDC collabore avec des acteurs publics, techniques, financiers et humanitaires pour amplifier la protection des enfants et des femmes."
        imageUrl="/src/assets/images/osef-official/accompagnement-femme.jpg"
        imageAlt="Collaboration terrain OSEF-RDC avec les femmes et partenaires"
      />

      <section className="py-12 lg:py-16 bg-[#F8FAFC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-wrap items-center gap-1.5 bg-white border border-slate-200 p-1.5 rounded-xl w-fit">
            {(Object.keys(CATEGORY_LABELS) as Array<'all' | PartnerCategory>).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === cat
                    ? 'bg-[#0F3460] text-white'
                    : 'text-slate-600 hover:text-[#0F3460]'
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          {filtered.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filtered.map((partner) => (
                <article
                  key={partner.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-4">
                    <div className="h-16 flex items-center">
                      {partner.logoUrl ? (
                        <SafeImage
                          src={partner.logoUrl}
                          alt={partner.name}
                          className="max-h-14 w-auto object-contain"
                          fallbackTitle={partner.name}
                        />
                      ) : (
                        <div className="h-12 w-12 rounded-lg bg-[#0F3460]/10 flex items-center justify-center">
                          <Handshake className="w-6 h-6 text-[#0F3460]" />
                        </div>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-xs text-[#1B6B4A] font-medium">
                        {CATEGORY_LABELS[partner.category]}
                      </p>
                      <h2 className="font-serif text-xl font-semibold text-[#0F3460]">
                        {partner.name}
                      </h2>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {partner.description}
                      </p>
                    </div>
                  </div>
                  {partner.websiteUrl && (
                    <a
                      href={partner.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F3460] hover:text-[#1B6B4A] pt-2 border-t border-slate-100"
                    >
                      Site officiel
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto space-y-4">
              <Handshake className="w-10 h-10 text-[#1B6B4A] mx-auto" />
              <h2 className="font-serif text-2xl font-semibold text-[#0F3460]">
                Partenariats officiels administrables
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Aucun partenaire n’est encore affiché dans cette catégorie. OSEF-RDC ne publie que les partenaires officiellement confirmés et enregistrés par la Direction Exécutive.
              </p>
              <Link
                to="/contact?type=partenariat"
                className="inline-flex items-center rounded-lg bg-[#0F3460] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0A2545]"
              >
                Initier un partenariat
              </Link>
            </div>
          )}
        </div>
      </section>
    </PublicLayout>
  );
}
