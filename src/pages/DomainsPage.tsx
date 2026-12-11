import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PublicLayout } from '../components/Layout';
import { PageHeroBanner } from '../components/PageHeroBanner';
import { SafeImage } from '../components/SafeImage';
import { SeoHead } from '../components/SeoHead';
import { useSiteData } from '../context/SiteContext';

export function DomainsPage() {
  const { data } = useSiteData();
  const domains = data?.domains || [];

  return (
    <PublicLayout overlayHeader>
      <SeoHead
        title="Domaines d'intervention — OSEF-RDC"
        description="Les sept domaines d'intervention d'OSEF-RDC : protection de l'enfant, autonomisation des femmes, éducation, santé, WASH, paix et environnement."
      />

      <PageHeroBanner
        kicker="Mandat opérationnel · Est de la RDC"
        title="Domaines d’intervention"
        description="OSEF-RDC déploie une réponse intégrée autour de sept secteurs prioritaires pour protéger, défendre et accompagner les enfants et les femmes."
        imageUrl="/src/assets/images/osef-official/enfants-communautes.jpg"
        imageAlt="Protection et accompagnement des enfants par OSEF-RDC"
      />

      <section className="py-14 lg:py-20 bg-[#F8FAFC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          {domains.map((domain) => (
            <article
              key={domain.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12"
            >
              <div className="lg:col-span-4 aspect-[4/3] lg:aspect-auto bg-slate-100">
                <SafeImage
                  src={domain.imageUrl}
                  alt={domain.imageAlt || domain.title}
                  className="w-full h-full object-cover"
                  fallbackTitle={domain.title}
                />
              </div>
              <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <p className="font-mono text-xs text-[#1B6B4A] tabular-nums">
                    Domaine {domain.number}
                  </p>
                  <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#0F3460]">
                    {domain.title}
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                    {domain.presentation}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-100">
                  <span className="text-xs text-slate-500">
                    {domain.objectives.length} objectifs · {domain.axes.length} axes d’intervention
                  </span>
                  <div className="flex items-center gap-3">
                    <Link
                      to={`/domaines-intervention/${domain.slug}`}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#0F3460] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A2545] transition-colors"
                    >
                      Voir la fiche complète
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </PublicLayout>
  );
}
