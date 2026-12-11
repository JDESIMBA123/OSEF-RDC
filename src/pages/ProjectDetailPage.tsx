import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, CheckCircle2, FileDown, Handshake, MapPin } from 'lucide-react';
import { PublicLayout } from '../components/Layout';
import { SafeImage } from '../components/SafeImage';
import { SeoHead } from '../components/SeoHead';
import { useSiteData } from '../context/SiteContext';

export function ProjectDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data, loading } = useSiteData();

  const project = data?.projects.find((p) => p.slug === slug);
  const domain = data?.domains.find((d) => d.slug === project?.domainSlug);
  const partners = (data?.partners || []).filter((p) => project?.partnerIds.includes(p.id));
  const documents = (data?.documents || []).filter((d) => project?.documentIds.includes(d.id));

  if (!loading && !project) {
    return (
      <PublicLayout>
        <div className="max-w-3xl mx-auto px-4 py-24 text-center space-y-4">
          <h1 className="font-serif text-3xl font-semibold text-[#0F3460]">Projet introuvable</h1>
          <Link
            to="/projets"
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F3460] px-5 py-2.5 text-sm font-semibold text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour aux projets
          </Link>
        </div>
      </PublicLayout>
    );
  }

  return (
    <PublicLayout overlayHeader>
      <SeoHead
        title={`${project?.title || 'Projet'} — OSEF-RDC`}
        description={project?.summary || "Fiche détaillée d'un projet OSEF-RDC."}
      />

      {project && (
        <>
          <section className="relative bg-[#0A192F] text-white pt-28 pb-10 md:pt-24 md:pb-12 lg:pt-26 lg:pb-14 overflow-hidden">
            {project.coverImageUrl && (
              <SafeImage
                src={project.coverImageUrl}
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
                to="/projets"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Tous les projets
              </Link>
              <p className="text-xs text-[#F5B82E] font-medium">
                {project.status === 'en_cours'
                  ? 'Projet en cours'
                  : project.status === 'realise'
                    ? 'Projet réalisé'
                    : 'Projet en préparation'}
                {domain ? ` · ${domain.title}` : ''}
              </p>
              <h1 className="font-serif text-3xl sm:text-5xl font-semibold max-w-4xl">
                {project.title}
              </h1>
              <div className="flex flex-wrap items-center gap-5 text-xs sm:text-sm text-slate-200 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-amber-300" />
                  {project.locality}, {project.zone}
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Calendar className="w-4 h-4 text-amber-300" />
                  Début : {project.startDate}
                  {project.endDate ? ` · Fin : ${project.endDate}` : ''}
                </span>
              </div>
            </div>
          </section>

          <section className="py-12 lg:py-16 bg-[#F8FAFC]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
              <div className="lg:col-span-8 space-y-8">
                {project.coverImageUrl && (
                  <div className="rounded-xl overflow-hidden border border-slate-200 bg-white aspect-[16/9]">
                    <SafeImage
                      src={project.coverImageUrl}
                      alt={project.title}
                      className="w-full h-full object-cover"
                      fallbackTitle={project.title}
                    />
                  </div>
                )}

                <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
                  <h2 className="font-serif text-2xl font-semibold text-[#0F3460]">
                    Présentation du projet
                  </h2>
                  <p className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line max-w-2xl">
                    {project.description || project.summary}
                  </p>
                </div>

                {project.documentedResults.length > 0 && (
                  <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
                    <h2 className="font-serif text-2xl font-semibold text-[#1B6B4A]">
                      Résultats documentés
                    </h2>
                    <ul className="space-y-3">
                      {project.documentedResults.map((res, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700">
                          <CheckCircle2 className="w-4 h-4 text-[#1B6B4A] shrink-0 mt-0.5" />
                          <span>{res}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {project.galleryImages.length > 0 && (
                  <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
                    <h2 className="font-serif text-2xl font-semibold text-[#0F3460]">
                      Galerie photographique
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {project.galleryImages.map((imgUrl, idx) => (
                        <div key={idx} className="aspect-[4/3] rounded-lg overflow-hidden border border-slate-200">
                          <SafeImage
                            src={imgUrl}
                            alt={`${project.title} — photo ${idx + 1}`}
                            className="w-full h-full object-cover"
                            fallbackTitle={project.title}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <aside className="lg:col-span-4 space-y-6">
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h3 className="font-serif text-lg font-semibold text-[#0F3460]">
                    Partenaires associés
                  </h3>
                  {partners.length > 0 ? (
                    <ul className="space-y-3">
                      {partners.map((p) => (
                        <li key={p.id} className="flex items-center gap-3 text-sm text-slate-700">
                          <Handshake className="w-4 h-4 text-[#1B6B4A] shrink-0" />
                          <span>{p.name}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-500">Aucun partenaire associé renseigné.</p>
                  )}
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h3 className="font-serif text-lg font-semibold text-[#0F3460]">
                    Documents téléchargeables
                  </h3>
                  {documents.length > 0 ? (
                    <ul className="space-y-2.5">
                      {documents.map((doc) => (
                        <li key={doc.id}>
                          <a
                            href={doc.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2.5 text-sm font-medium text-[#0F3460] hover:text-[#1B6B4A]"
                          >
                            <FileDown className="w-4 h-4 shrink-0" />
                            <span>{doc.title}</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-500">Aucun document annexé pour ce projet.</p>
                  )}
                </div>
              </aside>
            </div>
          </section>
        </>
      )}
    </PublicLayout>
  );
}
