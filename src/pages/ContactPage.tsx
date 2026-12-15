import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Mail, MapPin, Phone, ShieldAlert } from 'lucide-react';
import { PublicLayout } from '../components/Layout';
import { PageHeroBanner } from '../components/PageHeroBanner';
import { SeoHead } from '../components/SeoHead';
import {
  FacebookBrandIcon,
  LinkedInBrandIcon,
  WhatsAppBrandIcon,
  XBrandIcon,
} from '../components/SocialBrandIcons';
import { useSiteData } from '../context/SiteContext';

export function ContactPage() {
  const { data } = useSiteData();
  const [searchParams] = useSearchParams();
  const settings = data?.settings;

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [organization, setOrganization] = useState('');
  const [requestType, setRequestType] = useState<
    'partenariat' | 'information' | 'presse' | 'orientation' | 'autre'
  >('information');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // Honeypot

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ referenceId: string; message: string } | null>(null);

  useEffect(() => {
    const typeParam = searchParams.get('type');
    const objParam = searchParams.get('objet');
    if (
      typeParam &&
      ['partenariat', 'information', 'presse', 'orientation', 'autre'].includes(typeParam)
    ) {
      setRequestType(typeParam as typeof requestType);
    }
    if (objParam) {
      setSubject(`Demande concernant : ${objParam}`);
    }
  }, [searchParams]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          email,
          phone,
          organization,
          requestType,
          subject,
          message,
          website,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        referenceId?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || "Impossible d'envoyer votre message.");
        return;
      }
      setReceipt({
        referenceId: json.referenceId || 'OSEF',
        message: json.message || 'Message transmis avec succès.',
      });
      setFullName('');
      setEmail('');
      setPhone('');
      setOrganization('');
      setSubject('');
      setMessage('');
    } catch {
      setError('Erreur réseau lors de la transmission.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout overlayHeader>
      <SeoHead
        title="Contact — OSEF-RDC"
        description="Contactez l'Observatoire de la Situation des Enfants et des Femmes (OSEF-RDC) à Uvira, Sud-Kivu."
      />

      <PageHeroBanner
        kicker="Secrétariat institutionnel"
        title="Contacter OSEF-RDC"
        description="Écrivez directement à notre coordination à Uvira et Bukavu (Sud-Kivu) pour toute demande de partenariat, d’information ou de collaboration institutionnelle."
        imageUrl="/src/assets/images/osef-official/sensibilisation-communautaire.jpg"
        imageAlt="Équipe de terrain OSEF-RDC"
      />

      <section className="py-12 lg:py-16 bg-[#F8FAFC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Official Coordinates */}
          <aside className="lg:col-span-4 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <h2 className="font-serif text-xl font-semibold text-[#0F3460]">
                Coordonnées officielles
              </h2>

              <div className="space-y-4 text-sm text-slate-700">
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#1B6B4A] shrink-0 mt-1" />
                  <div>
                    <p className="font-semibold text-[#0F3460]">Siège social</p>
                    <p>{settings?.headquarters || 'Uvira, Sud-Kivu, RDC'}</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-[#1B6B4A] shrink-0 mt-1" />
                  <div>
                    <p className="font-semibold text-[#0F3460]">Email officiel</p>
                    <a
                      href={`mailto:${settings?.email || 'osefbukavu.rdc18@gmail.com'}`}
                      className="text-[#0F3460] hover:underline break-all"
                    >
                      {settings?.email || 'osefbukavu.rdc18@gmail.com'}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Phone className="w-4 h-4 text-[#1B6B4A] shrink-0 mt-1" />
                  <div>
                    <p className="font-semibold text-[#0F3460]">Téléphone</p>
                    <a
                      href={`tel:${(settings?.phone || '+243999864008').replace(/\s+/g, '')}`}
                      className="tabular-nums hover:underline"
                    >
                      {settings?.phone || '+243 999 864 008'}
                    </a>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 text-xs text-slate-500 space-y-2">
                <p>Direction Exécutive : {settings?.executiveDirector || 'Mme KAJURU KASISI Alice'}</p>
                {settings?.socialLinks &&
                  Object.values(settings.socialLinks).some((v) => v && v.trim() !== '') && (
                    <div className="pt-2 space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Suivez OSEF-RDC
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {settings.socialLinks.facebook && (
                          <a
                            href={settings.socialLinks.facebook}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F3460] hover:border-[#1877F2]/40 hover:bg-[#1877F2]/5 transition-colors"
                          >
                            <FacebookBrandIcon className="w-3.5 h-3.5 text-[#1877F2]" />
                            <span>Facebook</span>
                          </a>
                        )}
                        {settings.socialLinks.linkedin && (
                          <a
                            href={settings.socialLinks.linkedin}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F3460] hover:border-[#0A66C2]/40 hover:bg-[#0A66C2]/5 transition-colors"
                          >
                            <LinkedInBrandIcon className="w-3.5 h-3.5 text-[#0A66C2]" />
                            <span>LinkedIn</span>
                          </a>
                        )}
                        {settings.socialLinks.twitter && (
                          <a
                            href={settings.socialLinks.twitter}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F3460] hover:border-slate-400 hover:bg-slate-100 transition-colors"
                          >
                            <XBrandIcon className="w-3.5 h-3.5 text-slate-900" />
                            <span>X</span>
                          </a>
                        )}
                        {settings.socialLinks.whatsapp && (
                          <a
                            href={settings.socialLinks.whatsapp}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F3460] hover:border-[#25D366]/50 hover:bg-[#25D366]/10 transition-colors"
                          >
                            <WhatsAppBrandIcon className="w-3.5 h-3.5 text-[#16A34A]" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                      </div>
                    </div>
                  )}
              </div>
            </div>

            <div className="bg-[#E8F3EE] border border-[#1B6B4A]/25 rounded-xl p-5 flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-[#1B6B4A] shrink-0 mt-0.5" />
              <p className="text-xs text-slate-700 leading-relaxed">
                <strong>Confidentialité et protection :</strong> Ne saisissez pas de données médicales sensibles ni d’informations permettant d’identifier des enfants mineurs ou des survivantes de violences dans ce formulaire public. Utilisez la mention « Demande d’orientation confidentielle » pour être rappelé de manière sécurisée.
              </p>
            </div>
          </aside>

          {/* Contact Form */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            {receipt ? (
              <div className="bg-[#E8F3EE] border border-[#1B6B4A]/25 rounded-xl p-8 space-y-4">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-7 h-7 text-[#1B6B4A]" />
                  <h2 className="font-serif text-2xl font-semibold text-[#0F3460]">
                    Accusé de réception
                  </h2>
                </div>
                <p className="text-sm text-slate-700">{receipt.message}</p>
                <p className="text-xs font-mono text-[#0F3460]">
                  Référence dossier : {receipt.referenceId}
                </p>
                <button
                  type="button"
                  onClick={() => setReceipt(null)}
                  className="rounded-lg bg-[#0F3460] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Envoyer un autre message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <h2 className="font-serif text-2xl font-semibold text-[#0F3460]">
                  Formulaire de contact
                </h2>

                {/* Antispam Honeypot */}
                <input
                  type="text"
                  name="website"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                  className="hidden"
                  aria-hidden="true"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="c-name" className="block text-xs font-medium text-slate-700 mb-1">
                      Nom complet *
                    </label>
                    <input
                      id="c-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0F3460] focus:outline-none focus:ring-2 focus:ring-[#0F3460]/15"
                    />
                  </div>
                  <div>
                    <label htmlFor="c-email" className="block text-xs font-medium text-slate-700 mb-1">
                      Adresse email *
                    </label>
                    <input
                      id="c-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0F3460] focus:outline-none focus:ring-2 focus:ring-[#0F3460]/15"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="c-phone" className="block text-xs font-medium text-slate-700 mb-1">
                      Téléphone
                    </label>
                    <input
                      id="c-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0F3460] focus:outline-none focus:ring-2 focus:ring-[#0F3460]/15"
                    />
                  </div>
                  <div>
                    <label htmlFor="c-org" className="block text-xs font-medium text-slate-700 mb-1">
                      Organisation / Institution
                    </label>
                    <input
                      id="c-org"
                      type="text"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0F3460] focus:outline-none focus:ring-2 focus:ring-[#0F3460]/15"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="c-type" className="block text-xs font-medium text-slate-700 mb-1">
                      Type de demande *
                    </label>
                    <select
                      id="c-type"
                      value={requestType}
                      onChange={(e) => setRequestType(e.target.value as typeof requestType)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0F3460] focus:outline-none"
                    >
                      <option value="information">Demande d’information</option>
                      <option value="partenariat">Proposition de partenariat</option>
                      <option value="orientation">Demande d’orientation confidentielle</option>
                      <option value="presse">Presse & communication</option>
                      <option value="autre">Autre demande</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="c-subject" className="block text-xs font-medium text-slate-700 mb-1">
                      Objet *
                    </label>
                    <input
                      id="c-subject"
                      type="text"
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0F3460] focus:outline-none focus:ring-2 focus:ring-[#0F3460]/15"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="c-msg" className="block text-xs font-medium text-slate-700 mb-1">
                    Message *
                  </label>
                  <textarea
                    id="c-msg"
                    rows={5}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0F3460] focus:outline-none focus:ring-2 focus:ring-[#0F3460]/15"
                  />
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center rounded-lg bg-[#0F3460] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0A2545] transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Transmission en cours...' : 'Envoyer le message'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
