import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Droplets,
  FolderKanban,
  GraduationCap,
  HeartHandshake,
  HeartPulse,
  Leaf,
  MapPin,
  Scale,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { PublicLayout } from '../components/Layout';
import { NewsletterBox } from '../components/NewsletterBox';
import { PartnersSlideshow } from '../components/PartnersSlideshow';
import { SafeImage } from '../components/SafeImage';
import { SeoHead } from '../components/SeoHead';
import { useSiteData } from '../context/SiteContext';

function getDomainIcon(slug: string) {
  switch (slug) {
    case 'protection-enfant':
      return ShieldCheck;
    case 'protection-autonomisation-femmes':
      return HeartHandshake;
    case 'education-formation-professionnelle':
      return GraduationCap;
    case 'sante-nutrition-ssr':
      return HeartPulse;
    case 'eau-hygiene-assainissement':
      return Droplets;
    case 'paix-cohesion-droits-humains':
      return Scale;
    case 'environnement-developpement-durable':
      return Leaf;
    default:
      return ShieldCheck;
  }
}

export function HomePage() {
  const { data, loading } = useSiteData();

  const settings = data?.settings;
  const domains = data?.domains || [];
  const projects = (data?.projects || []).slice(0, 3);
  const articles = data?.articles || [];
  const latestNews = articles.slice(0, 3);
  const recentPublications = articles.slice(0, 4);
  const partners = data?.partners || [];
  const gallery = (data?.gallery || []).slice(0, 4);

  const visionSection = data?.institutionalSections.find((s) => s.key === 'vision');
  const missionSection = data?.institutionalSections.find((s) => s.key === 'mission');

  const impactCards = [
    {
      value: '2 000',
      label: 'Personnes accompagnées depuis 2018',
      detail: 'Action humanitaire et communautaire documentée',
      icon: Users,
    },
    {
      value: '500',
      label: 'Enfants protégés et accompagnés',
      detail: 'Prévention, orientation et suivi confidentiel',
      icon: ShieldCheck,
    },
    {
      value: '450',
      label: 'Femmes accompagnées',
      detail: 'Protection, droits et autonomisation',
      icon: HeartHandshake,
    },
    {
      value: '450',
      label: 'Jeunes encadrés et formés',
      detail: 'Ateliers de formation et capacités',
      icon: GraduationCap,
    },
    {
      value: '600',
      label: 'Santé, droits humains & assistance',
      detail: '300 santé & sensibilisation · 300 aide communautaire',
      icon: HeartPulse,
    },
    {
      value: 'Sud & Nord-Kivu',
      label: 'Siège à Uvira · Bureau à Bukavu',
      detail: settings?.executiveDirector || 'Mme KAJURU KASISI Alice',
      icon: MapPin,
    },
  ];

  return (
    <PublicLayout overlayHeader>
      <SeoHead
        title={settings?.seoTitle || 'OSEF-RDC — Observatoire de la Situation des Enfants et des Femmes'}
        description={
          settings?.seoDescription ||
          "Organisation humanitaire créée le 15 août 2018 à Uvira (Sud-Kivu, RDC). Protéger – Défendre – Accompagner."
        }
      />

      {/* 1. IMMERSIVE HERO + DARK DOMAINS BAND */}
      <div className="bg-[#0A192F] text-white">
        {/* Hero Banner */}
        <section className="relative bg-[#071324] overflow-hidden pt-28 pb-10 md:pt-24 md:pb-16 lg:min-h-[580px] lg:pt-24 lg:pb-18 flex items-center">
          {/* Background photography: complete uncropped image on mobile, full-bleed on tablet/PC */}
          <SafeImage
            src="/src/assets/images/osef-official/sensibilisation-communautaire.jpg"
            alt="Équipe OSEF-RDC en sensibilisation communautaire au Sud-Kivu"
            className="absolute inset-x-0 top-24 bottom-0 md:inset-0 w-full h-[calc(100%-6rem)] md:h-full object-contain object-center md:object-cover md:object-[center_30%]"
            fallbackTitle="OSEF-RDC · Sud-Kivu & Nord-Kivu"
          />
          {/* Rich deep dark atmospheric gradient (left depth + dramatic contrast on both phone and PC) */}
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#071324]/88 via-[#0A192F]/62 to-[#0A192F]/30 md:from-[#071324]/95 md:via-[#0A192F]/82 md:to-[#0A192F]/40"
            aria-hidden="true"
          />
          <div
            className="md:hidden absolute inset-x-0 top-20 h-20 bg-gradient-to-b from-[#071324] via-[#071324]/60 to-transparent"
            aria-hidden="true"
          />
          <div
            className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0A192F] via-[#0A192F]/70 to-transparent"
            aria-hidden="true"
          />

          <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-4 sm:space-y-6 drop-shadow-[0_2px_10px_rgba(7,19,36,0.75)]">
              <p className="text-xs font-sans font-semibold uppercase tracking-[0.16em] text-[#F5B82E]">
                {settings?.orgName || 'Observatoire de la Situation des Enfants et des Femmes'} · Fondé le{' '}
                {settings?.foundedDate || '15 août 2018'}
              </p>
              <h1 className="font-serif text-3xl sm:text-5xl lg:text-6xl font-semibold text-white leading-[1.08] tracking-tight">
                {settings?.heroTitle || 'Protéger – Défendre – Accompagner'}
              </h1>
              <p className="text-sm sm:text-lg text-slate-100 leading-relaxed max-w-xl">
                {settings?.heroSubtitle}
              </p>
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3.5 pt-1 sm:pt-2">
                <Link
                  to="/faire-un-don"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#F5B82E] px-5 py-2.5 sm:px-6 sm:py-3 text-sm font-semibold text-[#081526] hover:bg-[#e5aa22] transition-colors whitespace-nowrap shrink-0 shadow-sm"
                >
                  <HeartHandshake className="w-4 h-4" />
                  Faire un don
                </Link>
                <Link
                  to="/a-propos"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1B6B4A] px-5 py-2.5 sm:px-6 sm:py-3 text-sm font-semibold text-white hover:bg-[#15573C] transition-colors whitespace-nowrap shrink-0"
                >
                  Découvrir OSEF-RDC
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/domaines-intervention"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F]/65 backdrop-blur-sm border border-white/40 px-5 py-2.5 sm:px-6 sm:py-3 text-sm font-semibold text-white hover:bg-white/15 transition-colors whitespace-nowrap shrink-0"
                >
                  Nos interventions
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Domaines d'intervention (Dark Textured Grid matching reference style) */}
        <section className="relative pb-16 lg:pb-20 pt-6 bg-[#0B1C34] overflow-hidden">
          <SafeImage
            src="/src/assets/images/hero_osef_rdc_1796979911135.jpg"
            alt=""
            className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none"
            fallbackTitle=""
          />
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#F5B82E]">
                  Action multisectorielle
                </p>
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-white mt-1">
                  Nos sept domaines d’intervention
                </h2>
              </div>
              <Link
                to="/domaines-intervention"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-200 hover:text-[#F5B82E] transition-colors whitespace-nowrap shrink-0"
              >
                Voir le détail des 7 axes
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {domains.map((domain) => {
                const Icon = getDomainIcon(domain.slug);
                return (
                  <Link
                    key={domain.id}
                    to={`/domaines-intervention/${domain.slug}`}
                    className="group bg-[#132642]/90 border border-white/12 rounded-xl p-5 flex flex-col justify-between gap-4 hover:bg-[#193154] hover:border-[#F5B82E]/50 transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="h-9 w-9 rounded-lg bg-white/10 flex items-center justify-center text-[#F5B82E] group-hover:bg-[#F5B82E] group-hover:text-[#081526] transition-colors">
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          {domain.number}
                        </span>
                      </div>
                      <h3 className="font-serif text-base font-semibold text-white leading-snug group-hover:text-[#F5B82E] transition-colors">
                        {domain.title}
                      </h3>
                      <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
                        {domain.shortDescription}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F5B82E]">
                      Découvrir
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </Link>
                );
              })}

              {/* 8th balanced architectural tile linking to Zones d'intervention */}
              <Link
                to="/zones-intervention"
                className="group bg-[#1B6B4A]/25 border border-[#1B6B4A]/50 rounded-xl p-5 flex flex-col justify-between gap-4 hover:bg-[#1B6B4A]/40 hover:border-[#F5B82E]/60 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="h-9 w-9 rounded-lg bg-[#1B6B4A] flex items-center justify-center text-white">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <span className="font-mono text-xs text-emerald-300">RDC</span>
                  </div>
                  <h3 className="font-serif text-base font-semibold text-white leading-snug">
                    Zones d’intervention
                  </h3>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    Siège social à Uvira (Mulongwe), coordination à Bukavu (Ibanda) et actions au Sud-Kivu et Nord-Kivu.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5B82E]">
                  Voir nos implantations
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* 2. LIGHT IMPACT & INSTITUTIONAL SECTION ("Pourquoi OSEF-RDC / Impact depuis 2018") */}
      <section className="py-16 lg:py-20 bg-[#F4F6F9] border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#1B6B4A]">
                Identité & Résultats vérifiés
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0F3460] mt-1">
                L’engagement d’OSEF-RDC sur le terrain depuis 2018
              </h2>
            </div>
            <Link
              to="/a-propos"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F3460] hover:text-[#1B6B4A] whitespace-nowrap shrink-0"
            >
              Présentation institutionnelle complète
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Team Photo */}
            <div className="lg:col-span-5 flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="flex-1 min-h-[260px] bg-slate-100">
                <SafeImage
                  src="/src/assets/images/osef-official/equipe-osef.jpg"
                  alt="Équipe d'OSEF-RDC mobilisée sur le terrain au Sud-Kivu"
                  className="w-full h-full object-cover min-h-[260px]"
                  fallbackTitle="Équipe OSEF-RDC"
                />
              </div>
              <div className="p-5 bg-white border-t border-slate-100 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#1B6B4A]">
                  Vision & Mission
                </p>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {missionSection?.content ||
                    'Protéger – Défendre – Accompagner les enfants et les femmes en situation de vulnérabilité au Sud-Kivu et au Nord-Kivu.'}
                </p>
                {visionSection?.content && (
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {visionSection.content}
                  </p>
                )}
              </div>
            </div>

            {/* Right 6 Structured White Stat / Trust Tiles */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4 content-start">
              {impactCards.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="bg-white border border-slate-200 rounded-xl p-5 flex items-start gap-4"
                  >
                    <div className="h-10 w-10 rounded-lg bg-amber-50 border border-amber-200/70 flex items-center justify-center text-[#D97706] shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-serif text-xl font-semibold text-[#0F3460] tabular-nums">
                        {item.value}
                      </p>
                      <p className="text-sm font-semibold text-slate-800 mt-0.5">
                        {item.label}
                      </p>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 3. DARK FIELD GALLERY & PROJECTS SHOWCASE */}
      <section className="relative py-16 lg:py-20 bg-[#10233E] text-white overflow-hidden">
        <SafeImage
          src="/src/assets/images/osef-official/reunion-equipe.jpg"
          alt=""
          className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none"
          fallbackTitle=""
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#F5B82E]">
                En images sur le terrain
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-white mt-1">
                Activités de terrain & Galerie
              </h2>
            </div>
            <Link
              to="/galerie"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-200 hover:text-[#F5B82E] whitespace-nowrap shrink-0"
            >
              Ouvrir les {data?.gallery.length || 7} photos officielles
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* 4 Full-Bleed Photo Cards with Bottom Title Overlay */}
          {gallery.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {gallery.map((item) => (
                <Link
                  key={item.id}
                  to="/galerie"
                  className="group relative aspect-[4/3] rounded-xl overflow-hidden border border-white/15 bg-[#0A192F]"
                >
                  <SafeImage
                    src={item.mediaUrl}
                    alt={item.title}
                    className="w-full h-full object-cover object-top group-hover:scale-[1.04] transition-transform duration-300"
                    fallbackTitle={item.title}
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#061121]/90 via-[#061121]/25 to-transparent"
                    aria-hidden="true"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-4">
                    <p className="text-xs text-[#F5B82E] font-medium">
                      {item.location || item.activityType}
                    </p>
                    <h3 className="font-serif text-base font-semibold text-white mt-0.5 leading-snug">
                      {item.title}
                    </h3>
                  </div>
                </Link>
              ))}
            </div>
          )}

          {/* Projects Sub-bar (if any published projects exist, or administrable notice) */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-32 bg-white/5 border border-white/10 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : projects.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              {projects.map((project) => (
                <Link
                  key={project.id}
                  to={`/projets/${project.slug}`}
                  className="bg-[#162C4D] border border-white/12 rounded-xl p-5 hover:border-[#F5B82E]/50 transition-colors space-y-2"
                >
                  <p className="text-xs text-[#F5B82E]">
                    {project.zone} ·{' '}
                    {project.status === 'en_cours'
                      ? 'En cours'
                      : project.status === 'realise'
                        ? 'Réalisé'
                        : 'En préparation'}
                  </p>
                  <h3 className="font-serif text-lg font-semibold text-white">{project.title}</h3>
                  <p className="text-xs text-slate-300 line-clamp-2">{project.summary}</p>
                </Link>
              ))}
            </div>
          ) : (
            <div className="bg-[#162C4D]/80 border border-white/12 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <FolderKanban className="w-5 h-5 text-[#F5B82E] shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm text-slate-200">
                  Portefeuille de projets : les fiches projets détaillées saisies et validées dans le back-office s’affichent automatiquement dans cet espace.
                </p>
              </div>
              <Link
                to="/projets"
                className="rounded-lg border border-white/30 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10 whitespace-nowrap shrink-0"
              >
                Voir la rubrique projets
              </Link>
            </div>
          )}

          <div className="text-center pt-2">
            <Link
              to="/galerie"
              className="inline-flex items-center gap-2 rounded-lg border border-white/35 bg-white/10 px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#F5B82E] hover:text-[#081526] hover:border-[#F5B82E] transition-colors"
            >
              Voir toute la galerie d’activités
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* 4. PUBLICATIONS, ACTUALITES & PARTENAIRES OFFICIELS */}
      <section className="py-16 lg:py-20 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
          {/* Actualités & Publications */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-7 space-y-6">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-[#1B6B4A] mb-1">
                    Communication & Terrain
                  </p>
                  <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#0F3460]">
                    Dernières actualités
                  </h2>
                </div>
                <Link
                  to="/publications"
                  className="text-xs font-semibold text-[#0F3460] hover:text-[#1B6B4A] whitespace-nowrap"
                >
                  Toutes les publications →
                </Link>
              </div>

              {latestNews.length > 0 ? (
                <div className="space-y-4">
                  {latestNews.map((art) => (
                    <Link
                      key={art.id}
                      to={`/publications/${art.slug}`}
                      className="group flex flex-col sm:flex-row gap-5 bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 hover:border-[#0F3460]/40 transition-colors"
                    >
                      <div className="sm:w-44 aspect-[4/3] rounded-lg overflow-hidden shrink-0 bg-slate-100">
                        <SafeImage
                          src={art.coverImageUrl}
                          alt={art.title}
                          className="w-full h-full object-cover object-top"
                          fallbackTitle={art.title}
                        />
                      </div>
                      <div className="space-y-2 flex-1">
                        <p className="text-xs text-slate-500 flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5" />
                          <span className="tabular-nums">{art.publishedAt}</span>
                          <span aria-hidden="true">·</span>
                          <span>{art.authorName}</span>
                        </p>
                        <h3 className="font-serif text-lg font-semibold text-[#0F3460] group-hover:text-[#1B6B4A]">
                          {art.title}
                        </h3>
                        <p className="text-sm text-slate-600 line-clamp-2">{art.excerpt}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-6 text-sm text-slate-600 flex items-start gap-3">
                  <BookOpen className="w-5 h-5 text-[#0F3460] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium text-[#0F3460]">Aucune actualité publiée pour le moment</p>
                    <p className="mt-1">
                      Les articles publiés depuis l’espace d’administration apparaîtront automatiquement ici.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 space-y-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#D97706] mb-1">
                  Centre documentaire
                </p>
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#0F3460]">
                  Publications récentes
                </h2>
              </div>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-[#F8FAFC]">
                {recentPublications.map((pub) => (
                  <Link
                    key={pub.id}
                    to={`/publications/${pub.slug}`}
                    className="block p-4 hover:bg-white transition-colors"
                  >
                    <p className="text-xs text-slate-500 tabular-nums mb-1">{pub.publishedAt}</p>
                    <h3 className="text-sm font-semibold text-[#0F3460] hover:text-[#1B6B4A]">
                      {pub.title}
                    </h3>
                  </Link>
                ))}
              </div>
            </div>
          </div>

          {/* Partenaires */}
          <div>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#1B6B4A] mb-1">
                  Réseau & Alliances
                </p>
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#0F3460]">
                  Partenaires et collaborateurs
                </h2>
              </div>
              <Link
                to="/partenaires"
                className="text-sm font-semibold text-[#0F3460] hover:text-[#1B6B4A]"
              >
                Voir tous les partenaires →
              </Link>
            </div>

            <PartnersSlideshow partners={partners} />
          </div>
        </div>
      </section>

      {/* 5. FINAL DARK CALL TO ACTION + NEWSLETTER */}
      <section className="relative py-16 lg:py-20 bg-[#0A192F] text-white overflow-hidden">
        <SafeImage
          src="/src/assets/images/osef-official/atelier-osef.jpg"
          alt="Atelier de concertation OSEF-RDC"
          className="absolute inset-0 w-full h-full object-cover opacity-20"
          fallbackTitle="OSEF-RDC Collaboration"
        />
        <div
          className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center"
        >
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#F5B82E]">
              Agir ensemble
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-white leading-tight">
              {settings?.collaborationTitle ||
                'Agir ensemble pour la dignité des enfants et des femmes'}
            </h2>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-xl">
              {settings?.collaborationText ||
                "Institutions publiques, partenaires techniques et financiers, organisations de la société civile : collaborons pour renforcer l'impact au Sud-Kivu et au Nord-Kivu."}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/faire-un-don"
                className="inline-flex items-center gap-2 rounded-lg bg-[#F5B82E] px-5 py-2.5 text-sm font-semibold text-[#081526] hover:bg-[#e5aa22] transition-colors whitespace-nowrap"
              >
                <HeartHandshake className="w-4 h-4" />
                Faire un don
              </Link>
              <Link
                to="/contact?type=partenariat"
                className="inline-flex items-center gap-2 rounded-lg bg-[#1B6B4A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#15573C] transition-colors whitespace-nowrap"
              >
                Écrire à la Direction Exécutive
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/a-propos#gouvernance_equipe"
                className="inline-flex items-center rounded-lg border border-white/35 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                Gouvernance
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 bg-white text-[#0F172A] rounded-xl p-7 sm:p-9 space-y-4 shadow-xl">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#1B6B4A] mb-1">
                Lettre d’information
              </p>
              <h3 className="font-serif text-2xl font-semibold text-[#0F3460]">
                Suivre les activités d’OSEF-RDC
              </h3>
              <p className="text-sm text-slate-600 mt-1.5">
                Recevez nos rapports publics, communiqués officiels et actualités de terrain dans l’Est de la RDC.
              </p>
            </div>
            <NewsletterBox />
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
