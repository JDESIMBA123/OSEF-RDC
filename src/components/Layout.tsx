import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { HeartHandshake, Mail, MapPin, Menu, Phone, X } from 'lucide-react';
import { useSiteData } from '../context/SiteContext';
import { BrandMark } from './BrandMark';
import {
  FacebookBrandIcon,
  LinkedInBrandIcon,
  WhatsAppBrandIcon,
  XBrandIcon,
} from './SocialBrandIcons';

export function PublicLayout({
  children,
  overlayHeader = false,
}: {
  children: ReactNode;
  overlayHeader?: boolean;
}) {
  const { data } = useSiteData();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!overlayHeader) {
      setScrolled(false);
      return;
    }
    const onScroll = () => {
      setScrolled(window.scrollY > 36);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [overlayHeader]);

  const isOverlayActive = overlayHeader && !scrolled && !mobileMenuOpen;

  const settings = data?.settings;
  const acronym = settings?.acronym || 'OSEF-RDC';
  const orgName =
    settings?.orgName || 'Observatoire de la Situation des Enfants et des Femmes';
  const email = settings?.email || 'osefbukavu.rdc18@gmail.com';
  const phone = settings?.phone || '+243 999 864 008';
  const headquarters = settings?.headquarters || 'Uvira, Sud-Kivu, RDC';
  const slogan = settings?.slogan || 'Protéger – Défendre – Accompagner';

  const primaryTabs = [
    { to: '/', label: 'Accueil', end: true },
    { to: '/projets', label: 'Projets' },
    { to: '/publications', label: 'Réalisations' },
    { to: '/partenaires', label: 'Partenaires' },
    { to: '/a-propos', label: 'À propos' },
  ];

  const secondaryTabs = [
    { to: '/domaines-intervention', label: 'Domaines d’intervention' },
    { to: '/galerie', label: 'Galerie d’activités' },
    { to: '/zones-intervention', label: 'Zones d’intervention' },
  ];

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-xs lg:text-[13px] xl:text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1.5 border-b-2 ${
      isOverlayActive
        ? isActive
          ? 'text-[#F5B82E] border-[#F5B82E]'
          : 'text-slate-100/90 border-transparent hover:text-white hover:border-[#F5B82E]/70'
        : isActive
          ? 'text-[#0F3460] border-[#1B6B4A]'
          : 'text-slate-600 border-transparent hover:text-[#0F3460] hover:border-slate-300'
    }`;

  const mobileTabClass = ({ isActive }: { isActive: boolean }) =>
    `text-xs font-medium transition-colors whitespace-nowrap shrink-0 py-2 border-b-2 ${
      isOverlayActive
        ? isActive
          ? 'text-[#F5B82E] border-[#F5B82E]'
          : 'text-slate-100/90 border-transparent hover:text-white'
        : isActive
          ? 'text-[#0F3460] border-[#1B6B4A]'
          : 'text-slate-600 border-transparent hover:text-[#0F3460]'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Top Bar: Responsive Brand — 5 Visible Tabs — Primary CTA & Expandable Menu */}
      <header
        className={`${
          overlayHeader ? 'fixed top-0 inset-x-0' : 'sticky top-0'
        } z-40 transition-colors duration-200 ${
          isOverlayActive
            ? 'bg-[#0A192F]/75 backdrop-blur-md border-b border-white/15'
            : 'bg-white/95 backdrop-blur-sm border-b border-slate-200'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-4 lg:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <Link
            to="/"
            className="whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3460] rounded-md"
          >
            <BrandMark logoUrl={settings?.logoUrl} acronym={acronym} light={isOverlayActive} />
          </Link>

          {/* Zone 2: Visible single-line navigation tabs on PC / tablet (>= 768px) */}
          <nav
            className="hidden md:flex items-center justify-center gap-5 lg:gap-7 overflow-x-auto no-scrollbar min-w-0"
            aria-label="Navigation principale"
          >
            {primaryTabs.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={navLinkClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: Always-visible Faire un don + Contact CTA + Menu Drawer Trigger */}
          <div className="relative flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Link
              to="/faire-un-don"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F5B82E] px-2.5 py-1.5 sm:px-3.5 md:py-2 text-xs md:text-sm font-semibold text-[#081526] hover:bg-[#e5aa22] transition-colors whitespace-nowrap shrink-0 shadow-sm"
            >
              <HeartHandshake className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Faire un don</span>
            </Link>
            <Link
              to="/contact"
              className={`hidden sm:inline-flex items-center justify-center rounded-lg px-3 py-1.5 md:px-4 md:py-2 text-xs md:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                isOverlayActive
                  ? 'border border-white/35 bg-white/10 text-white hover:bg-white/20'
                  : 'bg-[#0F3460] text-white hover:bg-[#0A2545]'
              }`}
            >
              Contact
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Fermer le menu des rubriques' : 'Ouvrir les autres rubriques'}
              aria-expanded={mobileMenuOpen}
              title="Autres rubriques"
              className={`inline-flex items-center justify-center p-2 rounded-lg border cursor-pointer transition-colors ${
                isOverlayActive
                  ? 'border-white/30 text-white hover:bg-white/10'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

            {/* Desktop Dropdown Menu for Secondary Tabs (Domaines, Galerie, Zones) */}
            {mobileMenuOpen && (
              <div className="hidden md:block absolute right-0 top-full mt-2 w-64 rounded-xl bg-white border border-slate-200 shadow-xl py-2 z-50">
                <p className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Autres rubriques
                </p>
                {secondaryTabs.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `block px-4 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-[#0F3460]/10 text-[#0F3460]'
                          : 'text-slate-700 hover:bg-slate-50 hover:text-[#0F3460]'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Mobile Visible Tab Strip (< 768px): keeps the 5 primary tabs directly visible */}
        <nav
          className={`md:hidden border-t px-4 h-10 flex items-center justify-between gap-4 overflow-x-auto no-scrollbar ${
            isOverlayActive ? 'border-white/10 bg-[#0A192F]/85' : 'border-slate-100 bg-white/95'
          }`}
          aria-label="Onglets de navigation mobile"
        >
          {primaryTabs.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={mobileTabClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Mobile Full Drawer (includes Domaines, Galerie, Zones + main links) */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3 shadow-lg">
            <div>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Domaines, Galerie & Zones
              </p>
              <div className="grid grid-cols-1 gap-1">
                {secondaryTabs.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `block px-3 py-2 rounded-lg text-xs font-medium ${
                        isActive
                          ? 'bg-[#0F3460]/10 text-[#0F3460]'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </div>
            </div>
            <div className="border-t border-slate-100 pt-2 grid grid-cols-2 gap-1.5">
              {[
                ...primaryTabs,
                { to: '/faire-un-don', label: 'Faire un don', end: false },
                { to: '/contact', label: 'Contact', end: false },
              ].map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `block px-3 py-2 rounded-lg text-xs font-medium ${
                      isActive
                        ? 'bg-[#0F3460]/10 text-[#0F3460]'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* Institutional Footer */}
      <footer className="bg-[#071324] text-slate-200 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
            <div className="space-y-4">
              <BrandMark logoUrl={settings?.logoUrl} acronym={acronym} light />
              <p className="text-sm font-medium text-white">{orgName}</p>
              <p className="text-xs text-slate-300 leading-relaxed">{slogan}</p>
              <p className="text-xs text-slate-400">
                Créée le {settings?.foundedDate || '15 août 2018'} · Direction Exécutive :{' '}
                {settings?.executiveDirector || 'Mme KAJURU KASISI Alice'}
              </p>
            </div>

            <div>
              <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-slate-300 mb-4">
                Institution & Actions
              </h3>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <Link to="/a-propos" className="text-slate-300 hover:text-white transition-colors">
                    À propos d’OSEF-RDC
                  </Link>
                </li>
                <li>
                  <Link to="/domaines-intervention" className="text-slate-300 hover:text-white transition-colors">
                    Domaines d’intervention
                  </Link>
                </li>
                <li>
                  <Link to="/projets" className="text-slate-300 hover:text-white transition-colors">
                    Projets et réalisations
                  </Link>
                </li>
                <li>
                  <Link to="/zones-intervention" className="text-slate-300 hover:text-white transition-colors">
                    Zones d’intervention (Sud-Kivu & Nord-Kivu)
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-slate-300 mb-4">
                Ressources & Réseau
              </h3>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <Link to="/publications" className="text-slate-300 hover:text-white transition-colors">
                    Réalisations & publications
                  </Link>
                </li>
                <li>
                  <Link to="/partenaires" className="text-slate-300 hover:text-white transition-colors">
                    Partenaires
                  </Link>
                </li>
                <li>
                  <Link to="/galerie" className="text-slate-300 hover:text-white transition-colors">
                    Galerie d’activités
                  </Link>
                </li>
                <li>
                  <Link to="/newsletter/desinscription" className="text-slate-300 hover:text-white transition-colors">
                    Gestion newsletter
                  </Link>
                </li>
                <li>
                  <Link to="/admin/login" className="text-slate-300 hover:text-white transition-colors">
                    Espace administration
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-slate-300 mb-4">
                Coordonnées officielles
              </h3>
              <div className="flex items-start gap-2.5 text-sm text-slate-300">
                <MapPin className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                <span>Siège social : {headquarters}</span>
              </div>
              <div className="flex items-center gap-2.5 text-sm text-slate-300">
                <Mail className="w-4 h-4 text-[#D97706] shrink-0" />
                <a href={`mailto:${email}`} className="hover:text-white break-all">
                  {email}
                </a>
              </div>
              <div className="flex items-center gap-2.5 text-sm text-slate-300">
                <Phone className="w-4 h-4 text-[#D97706] shrink-0" />
                <a href={`tel:${phone.replace(/\s+/g, '')}`} className="hover:text-white tabular-nums">
                  {phone}
                </a>
              </div>
              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                <Link
                  to="/faire-un-don"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F5B82E] px-4 py-2 text-xs font-semibold text-[#081526] hover:bg-[#e5aa22] transition-colors whitespace-nowrap"
                >
                  <HeartHandshake className="w-3.5 h-3.5" />
                  Faire un don
                </Link>
                <Link
                  to="/contact"
                  className="inline-flex items-center justify-center rounded-lg bg-[#1B6B4A] px-4 py-2 text-xs font-medium text-white hover:bg-[#15573C] transition-colors whitespace-nowrap"
                >
                  Contacter le secrétariat
                </Link>
              </div>
              {settings?.socialLinks &&
                Object.values(settings.socialLinks).some((v) => v && v.trim() !== '') && (
                  <div className="pt-3 space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Nos réseaux officiels
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-200">
                      {settings.socialLinks.facebook && (
                        <a
                          href={settings.socialLinks.facebook}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 hover:bg-[#1877F2]/20 hover:border-[#1877F2]/50 hover:text-white transition-colors"
                        >
                          <FacebookBrandIcon className="w-3.5 h-3.5 text-[#60A5FA]" />
                          <span>Facebook</span>
                        </a>
                      )}
                      {settings.socialLinks.linkedin && (
                        <a
                          href={settings.socialLinks.linkedin}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 hover:bg-[#0A66C2]/20 hover:border-[#0A66C2]/50 hover:text-white transition-colors"
                        >
                          <LinkedInBrandIcon className="w-3.5 h-3.5 text-[#38BDF8]" />
                          <span>LinkedIn</span>
                        </a>
                      )}
                      {settings.socialLinks.twitter && (
                        <a
                          href={settings.socialLinks.twitter}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 hover:bg-white/15 hover:border-white/35 hover:text-white transition-colors"
                        >
                          <XBrandIcon className="w-3.5 h-3.5 text-slate-100" />
                          <span>X</span>
                        </a>
                      )}
                      {settings.socialLinks.whatsapp && (
                        <a
                          href={settings.socialLinks.whatsapp}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 hover:bg-[#25D366]/20 hover:border-[#25D366]/50 hover:text-white transition-colors"
                        >
                          <WhatsAppBrandIcon className="w-3.5 h-3.5 text-[#4ADE80]" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                    </div>
                  </div>
                )}
            </div>
          </div>

          <div className="mt-12 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-400">
            <p>
              © {new Date().getFullYear()} {orgName} ({acronym}). Tous droits réservés.
            </p>
            <p>
              Protection et confidentialité strictes des données des enfants et des bénéficiaires.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
