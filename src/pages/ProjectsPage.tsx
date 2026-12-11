import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, FolderKanban } from 'lucide-react';
import { PublicLayout } from '../components/Layout';
import { PageHeroBanner } from '../components/PageHeroBanner';
import { SafeImage } from '../components/SafeImage';
import { SeoHead } from '../components/SeoHead';
import { useSiteData } from '../context/SiteContext';
import type { ProjectStatus } from '../types/osef';

const STATUS_LABELS: Record<'all' | ProjectStatus, string> = {
  all: 'Tous',
  en_cours: 'En cours',
  realise: 'Réalisés',
  en_preparation: 'En préparation',
};

export function ProjectsPage() {
  const { data, loading } = useSiteData();
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [domainFilter, setDomainFilter] = useState<string>('all');
  const [zoneFilter, setZoneFilter] = useState<string>('all');

  const projects = data?.projects || [];
  const domains = data?.domains || [];

  const availableZones = useMemo(() => {
    const set = new Set<string>(['Sud-Kivu', 'Nord-Kivu']);
    projects.forEach((p) => {
      if (p.zone) set.add(p.zone);
    });
    return Array.from(set);
  }, [projects]);

  const filtered = useMemo(() => {
    return projects.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (domainFilter !== 'all' && p.domainSlug !== domainFilter) return false;
      if (zoneFilter !== 'all' && p.zone !== zoneFilter) return false;
      return true;
    });
  }, [projects, statusFilter, domainFilter, zoneFilter]);

  return (
    <PublicLayout overlayHeader>
      <SeoHead
        title="Projets — OSEF-RDC"
        description="Projets en cours, réalisés et en préparation d'OSEF-RDC au Sud-Kivu et au Nord-Kivu."
      />

      <PageHeroBanner
        kicker="Portefeuille opérationnel"
        title="Projets & Réalisations"
        description="Consultez les projets en cours, réalisés et en préparation documentés par OSEF-RDC dans l’Est de la République Démocratique du Congo."
        imageUrl="/src/assets/images/osef-official/atelier-osef.jpg"
        imageAlt="Ateliers et actions projets OSEF-RDC"
      />

      <section className="py-12 lg:py-16 bg-[#F8FAFC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          {/* Interactive Filter Controls */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
              {(['all', 'en_cours', 'realise', 'en_preparation'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === status
                      ? 'bg-white text-[#0F3460] shadow-sm'
                      : 'text-slate-600 hover:text-[#0F3460]'
                  }`}
                >
                  {STATUS_LABELS[status]}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Filtrer par secteur"
                value={domainFilter}
                onChange={(e) => setDomainFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#0F3460] focus:outline-none"
              >
                <option value="all">Tous les secteurs</option>
                {domains.map((d) => (
                  <option key={d.id} value={d.slug}>
                    {d.title}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrer par zone géographique"
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#0F3460] focus:outline-none"
              >
                <option value="all">Toutes les zones</option>
                {availableZones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Projects List */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : filtered.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filtered.map((project) => {
                const domainObj = domains.find((d) => d.slug === project.domainSlug);
                return (
                  <Link
                    key={project.id}
                    to={`/projets/${project.slug}`}
                    className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-[#0F3460]/40 transition-colors"
                  >
                    <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                      <SafeImage
                        src={project.coverImageUrl}
                        alt={project.title}
                        className="w-full h-full object-cover"
                        fallbackTitle={project.title}
                      />
                    </div>
                    <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        <p className="text-xs text-slate-500">
                          <span>{STATUS_LABELS[project.status]}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{project.zone}</span>
                          {domainObj && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{domainObj.title}</span>
                            </>
                          )}
                        </p>
                        <h2 className="font-serif text-xl font-semibold text-[#0F3460] group-hover:text-[#1B6B4A]">
                          {project.title}
                        </h2>
                        <p className="text-sm text-slate-600 line-clamp-3">{project.summary}</p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F3460]">
                        Détails du projet
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto space-y-4">
              <FolderKanban className="w-10 h-10 text-[#0F3460]/70 mx-auto" />
              <h2 className="font-serif text-2xl font-semibold text-[#0F3460]">
                {projects.length === 0
                  ? 'Aucun projet publié pour le moment'
                  : 'Aucun projet ne correspond à ces filtres'}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {projects.length === 0
                  ? "OSEF-RDC ne publie que des réalisations et projets documentés. Les fiches projets ajoutées et validées depuis le back-office d'administration s'afficheront automatiquement ici."
                  : 'Essayez de réinitialiser les critères de statut, de secteur ou de zone géographique.'}
              </p>
              {projects.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setDomainFilter('all');
                    setZoneFilter('all');
                  }}
                  className="inline-flex items-center rounded-lg bg-[#0F3460] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Réinitialiser les filtres
                </button>
              ) : (
                <Link
                  to="/contact"
                  className="inline-flex items-center rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-[#0F3460] hover:bg-slate-50"
                >
                  Contacter l’équipe programmes
                </Link>
              )}
            </div>
          )}
        </div>
      </section>
    </PublicLayout>
  );
}
