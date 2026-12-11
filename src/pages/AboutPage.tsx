import { Link } from 'react-router-dom';
import { ArrowRight, Mail, MapPin, Phone, UserCheck } from 'lucide-react';
import { PublicLayout } from '../components/Layout';
import { PageHeroBanner } from '../components/PageHeroBanner';
import { SafeImage } from '../components/SafeImage';
import { SeoHead } from '../components/SeoHead';
import { useSiteData } from '../context/SiteContext';

export function AboutPage() {
  const { data } = useSiteData();
  const settings = data?.settings;
  const sections = data?.institutionalSections || [];

  return (
    <PublicLayout overlayHeader>
      <SeoHead
        title={`À propos — ${settings?.acronym || 'OSEF-RDC'}`}
        description="Historique, présentation générale, vision, mission, objectifs, valeurs, approche et gouvernance d'OSEF-RDC."
      />

      <PageHeroBanner
        kicker={`Présentation institutionnelle · Créée le ${settings?.foundedDate || '15 août 2018'}`}
        title={settings?.orgName || 'Observatoire de la Situation des Enfants et des Femmes'}
        description={`${settings?.slogan || 'Protéger – Défendre – Accompagner'} — Siège social à ${settings?.headquarters || 'Uvira, Sud-Kivu, RDC'}.`}
        imageUrl="/src/assets/images/osef-official/equipe-osef.jpg"
        imageAlt="Équipe OSEF-RDC sur le terrain au Sud-Kivu"
        rightSlot={
          <div className="rounded-xl overflow-hidden border border-white/20 aspect-[16/10] shadow-lg">
            <SafeImage
              src="/src/assets/images/osef-official/equipe-osef.jpg"
              alt="Équipe OSEF-RDC sur le terrain au Sud-Kivu"
              className="w-full h-full object-cover"
              fallbackTitle="Équipe OSEF-RDC · Sud-Kivu"
            />
          </div>
        }
      />

      {/* Main Content with Chapter Sidebar */}
      <section className="py-14 lg:py-20 bg-[#F8FAFC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Sticky Chapter Index */}
          <aside className="lg:col-span-4 space-y-6">
            <div className="lg:sticky lg:top-24 space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <h2 className="font-sans text-xs font-semibold uppercase tracking-widest text-[#1B6B4A]">
                  Sommaire institutionnel
                </h2>
                <nav className="space-y-1.5" aria-label="Sections À propos">
                  {sections.map((sec) => (
                    <a
                      key={sec.id}
                      href={`#${sec.key}`}
                      className="flex items-center gap-2.5 text-sm text-slate-600 hover:text-[#0F3460] py-1 transition-colors"
                    >
                      <span className="font-mono text-xs text-slate-400 tabular-nums w-5">
                        {String(sec.order).padStart(2, '0')}
                      </span>
                      <span>{sec.title}</span>
                    </a>
                  ))}
                </nav>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <h3 className="font-serif text-lg font-semibold text-[#0F3460]">
                  Fiche signalétique
                </h3>
                <dl className="space-y-2.5 text-xs text-slate-600">
                  <div className="flex items-start gap-2">
                    <UserCheck className="w-4 h-4 text-[#1B6B4A] shrink-0 mt-0.5" />
                    <div>
                      <dt className="font-semibold text-slate-800">Directrice Exécutive</dt>
                      <dd>{settings?.executiveDirector || 'Mme KAJURU KASISI Alice'}</dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-[#1B6B4A] shrink-0 mt-0.5" />
                    <div>
                      <dt className="font-semibold text-slate-800">Siège social</dt>
                      <dd>{settings?.headquarters || 'Uvira, Sud-Kivu, RDC'}</dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Mail className="w-4 h-4 text-[#1B6B4A] shrink-0 mt-0.5" />
                    <div>
                      <dt className="font-semibold text-slate-800">Email officiel</dt>
                      <dd>{settings?.email || 'osefbukavu.rdc18@gmail.com'}</dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Phone className="w-4 h-4 text-[#1B6B4A] shrink-0 mt-0.5" />
                    <div>
                      <dt className="font-semibold text-slate-800">Téléphone</dt>
                      <dd className="tabular-nums">{settings?.phone || '+243 999 864 008'}</dd>
                    </div>
                  </div>
                </dl>
              </div>
            </div>
          </aside>

          {/* 12 Institutional Sections */}
          <div className="lg:col-span-8 space-y-6">
            {sections.map((sec) => (
              <article
                key={sec.id}
                id={sec.key}
                className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 scroll-mt-24 space-y-3"
              >
                <p className="font-mono text-xs text-[#1B6B4A] tabular-nums">
                  {String(sec.order).padStart(2, '0')} · Rubrique institutionnelle
                </p>
                <h2 className="font-serif text-2xl font-semibold text-[#0F3460]">
                  {sec.title}
                </h2>
                {sec.content ? (
                  <div className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line max-w-2xl">
                    {sec.content}
                  </div>
                ) : (
                  <div className="bg-[#F8FAFC] border border-dashed border-slate-300 rounded-lg p-4 text-xs sm:text-sm text-slate-600">
                    Rubrique administrable : le contenu détaillé de « {sec.title} » peut être rédigé et publié par la Direction ou l’équipe communication depuis l’espace d’administration afin de ne présenter que des éléments vérifiés et documentés.
                  </div>
                )}
              </article>
            ))}

            <div className="bg-[#E8F3EE] border border-[#1B6B4A]/20 rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-serif text-xl font-semibold text-[#0F3460]">
                  Découvrir nos axes d’action sur le terrain
                </h3>
                <p className="text-sm text-slate-600 mt-1">
                  Explorez les sept domaines d’intervention et nos zones d’action au Sud-Kivu et au Nord-Kivu.
                </p>
              </div>
              <Link
                to="/domaines-intervention"
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F3460] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0A2545] whitespace-nowrap shrink-0"
              >
                Domaines d’intervention
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
