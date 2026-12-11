import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Mail } from 'lucide-react';
import { PublicLayout } from '../components/Layout';
import { SafeImage } from '../components/SafeImage';
import { SeoHead } from '../components/SeoHead';
import { useSiteData } from '../context/SiteContext';

export function DomainDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data, loading } = useSiteData();

  const domain = data?.domains.find((d) => d.slug === slug);
  const linkedProjects = (data?.projects || []).filter((p) => p.domainSlug === slug);

  if (!loading && !domain) {
    return (
      <PublicLayout>
        <div className="max-w-3xl mx-auto px-4 py-24 text-center space-y-4">
          <h1 className="font-serif text-3xl font-semibold text-[#0F3460]">
            Domaine introuvable
          </h1>
          <p className="text-sm text-slate-600">
            Ce domaine d’intervention n’existe pas ou a été déplacé.
          </p>
          <Link
            to="/domaines-intervention"
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F3460] px-5 py-2.5 text-sm font-semibold text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour aux domaines
          </Link>
        </div>
      </PublicLayout>
    );
  }

  return (
    <PublicLayout overlayHeader>
      <SeoHead
        title={`${domain?.title || 'Domaine'} — OSEF-RDC`}
        description={domain?.shortDescription || "Domaine d'intervention d'OSEF-RDC."}
      />

      <section className="relative bg-[#0A192F] text-white pt-28 pb-10 md:pt-24 md:pb-12 lg:pt-26 lg:pb-14 overflow-hidden">
        {domain?.imageUrl && (
          <SafeImage
            src={domain.imageUrl}
            alt=""
            className="absolute inset-0 w-full h-full object-cover opacity-20"
            fallbackTitle=""
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#071324]/95 via-[#0A192F]/88 to-[#0A192F]/75"
          aria-hidden="true"
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <Link
            to="/domaines-intervention"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Tous les domaines d’intervention
          </Link>
          <p className="font-mono text-xs text-[#F5B82E]">
            Domaine {domain?.number}
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-semibold max-w-3xl">
            {domain?.title}
          </h1>
          <p className="text-base text-slate-200 max-w-2xl">{domain?.shortDescription}</p>
        </div>
      </section>

      {domain && (
        <section className="py-14 lg:py-20 bg-[#F8FAFC]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-8 space-y-8">
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-white aspect-[16/9]">
                <SafeImage
                  src={domain.imageUrl}
                  alt={domain.imageAlt || domain.title}
                  className="w-full h-full object-cover"
                  fallbackTitle={domain.title}
                />
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
                <h2 className="font-serif text-2xl font-semibold text-[#0F3460]">
                  Présentation sectorielle
                </h2>
                <p className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line max-w-2xl">
                  {domain.presentation}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h3 className="font-serif text-xl font-semibold text-[#0F3460]">
                    Objectifs
                  </h3>
                  <ul className="space-y-3">
                    {domain.objectives.map((obj, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700">
                        <CheckCircle2 className="w-4 h-4 text-[#1B6B4A] shrink-0 mt-0.5" />
                        <span>{obj}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h3 className="font-serif text-xl font-semibold text-[#1B6B4A]">
                    Axes d’intervention
                  </h3>
                  <ul className="space-y-3">
                    {domain.axes.map((axe, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700">
                        <span className="font-mono text-xs text-[#0F3460] mt-0.5 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span>{axe}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Linked Projects */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
                <h3 className="font-serif text-2xl font-semibold text-[#0F3460]">
                  Projets associés dans ce domaine
                </h3>
                {linkedProjects.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {linkedProjects.map((proj) => (
                      <Link
                        key={proj.id}
                        to={`/projets/${proj.slug}`}
                        className="border border-slate-200 rounded-lg p-4 hover:border-[#0F3460]/40 transition-colors space-y-1.5"
                      >
                        <p className="text-xs text-slate-500">
                          {proj.zone} · {proj.locality}
                        </p>
                        <h4 className="font-serif text-base font-semibold text-[#0F3460]">
                          {proj.title}
                        </h4>
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1B6B4A]">
                          Voir le projet <ArrowRight className="w-3 h-3" />
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-600">
                    Aucun projet rattaché à ce domaine n’est encore publié. Les projets documentés pour ce secteur apparaîtront automatiquement ici après leur publication dans l’administration.
                  </p>
                )}
              </div>
            </div>

            <aside className="lg:col-span-4 space-y-6">
              <div className="bg-[#0F3460] text-white rounded-xl p-6 space-y-4">
                <h3 className="font-serif text-xl font-semibold">
                  Contacter l’équipe sectorielle
                </h3>
                <p className="text-sm text-slate-200 leading-relaxed">
                  Pour un partenariat, une demande d’information ou une coordination technique sur « {domain.title} », contactez le secrétariat d’OSEF-RDC.
                </p>
                <Link
                  to={`/contact?objet=${encodeURIComponent(domain.title)}`}
                  className="inline-flex items-center justify-center gap-2 w-full rounded-lg bg-[#1B6B4A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15573C] transition-colors"
                >
                  <Mail className="w-4 h-4" />
                  Prendre contact
                </Link>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Autres domaines
                </h4>
                <ul className="space-y-2">
                  {(data?.domains || [])
                    .filter((d) => d.slug !== domain.slug)
                    .map((other) => (
                      <li key={other.id}>
                        <Link
                          to={`/domaines-intervention/${other.slug}`}
                          className="text-sm text-[#0F3460] hover:text-[#1B6B4A] flex items-center gap-2"
                        >
                          <span className="font-mono text-xs text-slate-400">{other.number}</span>
                          <span>{other.title}</span>
                        </Link>
                      </li>
                    ))}
                </ul>
              </div>
            </aside>
          </div>
        </section>
      )}
    </PublicLayout>
  );
}
