import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, MapPin } from 'lucide-react';
import { PublicLayout } from '../components/Layout';
import { PageHeroBanner } from '../components/PageHeroBanner';
import { SeoHead } from '../components/SeoHead';
import { useSiteData } from '../context/SiteContext';

type ProvinceKey = 'Sud-Kivu' | 'Nord-Kivu';

export function ZonesPage() {
  const { data } = useSiteData();
  const [selectedProvince, setSelectedProvince] = useState<ProvinceKey>('Sud-Kivu');

  const zones = data?.zones || [];
  const filteredZones = zones.filter(
    (z) => z.province === selectedProvince || (selectedProvince === 'Sud-Kivu' && z.province === 'Autre'),
  );

  return (
    <PublicLayout overlayHeader>
      <SeoHead
        title="Zones d'intervention — OSEF-RDC"
        description="Carte interactive des zones d'intervention d'OSEF-RDC en République Démocratique du Congo : Sud-Kivu (siège à Uvira, Bukavu) et Nord-Kivu."
      />

      <PageHeroBanner
        kicker="Ancrage territorial · Est de la RDC"
        title="Zones d’intervention"
        description="Basée à Uvira dans le Sud-Kivu, OSEF-RDC intervient principalement dans l’Est de la République Démocratique du Congo, notamment au Sud-Kivu et au Nord-Kivu."
        imageUrl="/src/assets/images/about_institution_uvira_1796979913220.jpg"
        imageAlt="Uvira, siège social d'OSEF-RDC au Sud-Kivu"
      />

      <section className="py-12 lg:py-16 bg-[#F8FAFC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Interactive DRC SVG Map */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-[#0F3460]">
                  Carte de la République Démocratique du Congo
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Cliquez sur le Sud-Kivu ou le Nord-Kivu pour consulter les implantations documentées.
                </p>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
                {(['Sud-Kivu', 'Nord-Kivu'] as const).map((prov) => (
                  <button
                    key={prov}
                    type="button"
                    onClick={() => setSelectedProvince(prov)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedProvince === prov
                        ? 'bg-[#0F3460] text-white'
                        : 'text-slate-600 hover:text-[#0F3460]'
                    }`}
                  >
                    {prov}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 sm:p-6">
              <svg
                viewBox="0 0 640 580"
                className="w-full h-auto max-h-[460px]"
                role="img"
                aria-label="Carte interactive de la République Démocratique du Congo mettant en évidence le Nord-Kivu et le Sud-Kivu"
              >
                {/* Stylized accurate-silhouette outline of DRC */}
                <path
                  d="M125 320 L75 340 L55 375 L88 388 L120 355 L145 350 L175 305 L188 220 L218 145 L255 95 L315 80 L395 68 L458 75 L495 102 L485 152 L498 188 L480 232 L458 265 L452 315 L446 378 L468 425 L455 488 L420 532 L370 520 L345 478 L310 470 L282 430 L248 425 L235 385 L195 372 L162 338 Z"
                  fill="#E2E8F0"
                  stroke="#94A3B8"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />

                {/* Congo River stylized arc */}
                <path
                  d="M110 345 C165 265, 225 145, 325 125 C395 110, 425 185, 418 280"
                  fill="none"
                  stroke="#CBD5E1"
                  strokeWidth="2.5"
                  strokeDasharray="6 6"
                />

                {/* Great Lakes East Border Reference */}
                <ellipse cx="486" cy="245" rx="10" ry="22" fill="#BAE6FD" opacity="0.85" />
                <ellipse cx="472" cy="312" rx="11" ry="44" fill="#BAE6FD" opacity="0.85" />

                {/* Nord-Kivu Interactive Region */}
                <g
                  onClick={() => setSelectedProvince('Nord-Kivu')}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label="Sélectionner la province du Nord-Kivu"
                >
                  <path
                    d="M442 175 L485 170 L492 205 L476 232 L440 226 L432 198 Z"
                    fill={selectedProvince === 'Nord-Kivu' ? '#1B6B4A' : '#0F3460'}
                    stroke="#FFFFFF"
                    strokeWidth="2.5"
                    className="transition-colors"
                  />
                  <circle cx="465" cy="212" r="4.5" fill="#FBBF24" />
                  <text
                    x="375"
                    y="204"
                    fill="#0F3460"
                    fontSize="13"
                    fontWeight="700"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    Nord-Kivu
                  </text>
                </g>

                {/* Sud-Kivu Interactive Region */}
                <g
                  onClick={() => setSelectedProvince('Sud-Kivu')}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label="Sélectionner la province du Sud-Kivu"
                >
                  <path
                    d="M432 232 L476 234 L468 292 L454 316 L418 302 L416 260 Z"
                    fill={selectedProvince === 'Sud-Kivu' ? '#1B6B4A' : '#0F3460'}
                    stroke="#FFFFFF"
                    strokeWidth="2.5"
                    className="transition-colors"
                  />
                  {/* Bukavu marker */}
                  <circle cx="464" cy="248" r="4.5" fill="#FFFFFF" stroke="#0F3460" strokeWidth="1.5" />
                  {/* Uvira HQ marker */}
                  <circle cx="462" cy="282" r="6" fill="#D97706" stroke="#FFFFFF" strokeWidth="2" />
                  <text
                    x="355"
                    y="276"
                    fill="#0F3460"
                    fontSize="13"
                    fontWeight="700"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    Sud-Kivu
                  </text>
                  <text
                    x="478"
                    y="286"
                    fill="#9A3412"
                    fontSize="12"
                    fontWeight="700"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    Uvira (Siège)
                  </text>
                  <text
                    x="478"
                    y="251"
                    fill="#0F3460"
                    fontSize="11"
                    fontWeight="600"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    Bukavu
                  </text>
                </g>

                {/* Kinshasa geographic reference */}
                <circle cx="136" cy="342" r="4" fill="#64748B" />
                <text
                  x="96"
                  y="330"
                  fill="#475569"
                  fontSize="11"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  Kinshasa
                </text>
              </svg>

              <div className="mt-4 pt-4 border-t border-slate-200 flex flex-wrap items-center gap-6 text-xs text-slate-600">
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-3 rounded-sm bg-[#1B6B4A] inline-block" />
                  Province sélectionnée
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-[#D97706] inline-block" />
                  Siège social (Uvira, Sud-Kivu)
                </span>
              </div>
            </div>
          </div>

          {/* Province Details & Administrable Localities */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#1B6B4A]">
                  Province active
                </p>
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#0F3460] mt-1">
                  {selectedProvince}
                </h2>
              </div>

              <div className="space-y-4">
                {filteredZones.length > 0 ? (
                  filteredZones.map((zone) => (
                    <div
                      key={zone.id}
                      className="border border-slate-200 rounded-lg p-4 bg-[#F8FAFC] space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold text-sm text-[#0F3460] flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-[#D97706] shrink-0" />
                          {zone.name}
                        </h3>
                        <span className="text-xs text-[#1B6B4A] font-medium shrink-0">
                          {zone.role}
                        </span>
                      </div>
                      {zone.notes && <p className="text-xs text-slate-600 leading-relaxed">{zone.notes}</p>}
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-slate-600">
                    Les localités détaillées pour le {selectedProvince} sont administrables depuis le back-office.
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100">
                <Link
                  to="/contact"
                  className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F3460] hover:text-[#1B6B4A]"
                >
                  Contacter la coordination de terrain
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
