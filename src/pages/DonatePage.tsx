import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Check,
  Copy,
  HeartHandshake,
  Landmark,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { PublicLayout } from '../components/Layout';
import { PageHeroBanner } from '../components/PageHeroBanner';
import { SeoHead } from '../components/SeoHead';
import { useSiteData } from '../context/SiteContext';

function CopyableRow({
  label,
  value,
  mono = false,
  copiedKey,
  onCopy,
}: {
  label: string;
  value?: string;
  mono?: boolean;
  copiedKey: string | null;
  onCopy: (key: string, val: string) => void;
}) {
  if (!value || !value.trim()) return null;
  const isCopied = copiedKey === label;

  return (
    <div className="flex items-center justify-between gap-3 py-3 border-b border-slate-100 last:border-b-0">
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p
          className={`text-sm font-semibold text-[#0F3460] mt-0.5 break-all ${
            mono ? 'font-mono tabular-nums tracking-tight' : ''
          }`}
        >
          {value}
        </p>
      </div>
      <button
        type="button"
        onClick={() => onCopy(label, value)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-[#0F3460] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        title={`Copier ${label}`}
      >
        {isCopied ? (
          <>
            <Check className="w-3.5 h-3.5 text-[#1B6B4A]" />
            <span className="text-[#1B6B4A]">Copié</span>
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5" />
            <span>Copier</span>
          </>
        )}
      </button>
    </div>
  );
}

export function DonatePage() {
  const { data } = useSiteData();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const settings = data?.settings;
  const donation = settings?.donationInfo;

  const airtelNumber = donation?.airtelMoneyNumber?.trim() || '+243 999 864 008';
  const mpesaNumber = donation?.mpesaNumber?.trim() || '+243 812 233 827';
  const hasThirdMobile = Boolean(
    donation?.mobileMoneyProvider?.trim() || donation?.mobileMoneyNumber?.trim(),
  );

  const hasBankDetails = Boolean(
    donation?.bankName?.trim() ||
      donation?.accountHolder?.trim() ||
      donation?.accountNumber?.trim() ||
      donation?.iban?.trim() ||
      donation?.swiftBic?.trim(),
  );

  const handleCopy = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      setCopiedKey(null);
    }
  };

  const email = settings?.email || 'osefbukavu.rdc18@gmail.com';
  const phone = settings?.phone || '+243 999 864 008 · +243 812 233 827';
  const headquarters =
    settings?.headquarters ||
    'Uvira, Commune de Mulongwe, Quartier Kakombe, Avenue Reboisement (Sud-Kivu, RDC)';

  return (
    <PublicLayout overlayHeader>
      <SeoHead
        title={`Faire un don — ${settings?.acronym || 'OSEF-RDC'}`}
        description="Soutenir les actions humanitaires d'OSEF-RDC via Mobile Money (Airtel Money, M-PESA) ou virement bancaire au Sud-Kivu et au Nord-Kivu."
      />

      <PageHeroBanner
        kicker="Soutenir notre action humanitaire"
        title="Faire un don à OSEF-RDC"
        description={
          donation?.introText ||
          "Votre contribution soutient directement la protection des enfants, l'autonomisation des femmes et l'assistance aux communautés vulnérables au Sud-Kivu et au Nord-Kivu."
        }
        imageUrl="/src/assets/images/osef-official/equipe-osef.jpg"
        imageAlt="Équipe OSEF-RDC mobilisée sur le terrain"
      />

      <section className="py-12 lg:py-16 bg-[#F8FAFC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          {/* 1. MOBILE MONEY EN PREMIER (Airtel Money & M-PESA) */}
          <div className="bg-white border border-[#1B6B4A]/25 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-xl bg-[#1B6B4A]/10 text-[#1B6B4A] flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#1B6B4A]">
                    Contribution directe & immédiate
                  </p>
                  <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#0F3460]">
                    Mobile Money — Airtel Money & M-PESA
                  </h2>
                </div>
              </div>
              <span className="rounded-lg bg-[#E8F3EE] border border-[#1B6B4A]/20 px-3 py-1 text-xs font-semibold text-[#1B6B4A]">
                RDC · USD / CDF
              </span>
            </div>

            <div
              className={`grid grid-cols-1 ${
                hasThirdMobile ? 'md:grid-cols-3' : 'md:grid-cols-2'
              } gap-4`}
            >
              {/* Airtel Money */}
              <div className="rounded-xl border border-red-200/80 bg-gradient-to-br from-red-50/60 to-white p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-red-700">
                    Airtel Money
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('Airtel Money', airtelNumber)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copiedKey === 'Airtel Money' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#1B6B4A]" />
                        <span className="text-[#1B6B4A]">Copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copier</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="font-mono text-xl sm:text-2xl font-bold text-[#0F3460] tabular-nums tracking-tight">
                  {airtelNumber}
                </p>
                {donation?.airtelMoneyName && (
                  <p className="text-xs text-slate-600">
                    Titulaire : <span className="font-semibold">{donation.airtelMoneyName}</span>
                  </p>
                )}
              </div>

              {/* M-PESA */}
              <div className="rounded-xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/60 to-white p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#1B6B4A]">
                    M-PESA (Vodacom)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('M-PESA', mpesaNumber)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#1B6B4A] hover:bg-emerald-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copiedKey === 'M-PESA' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copier</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="font-mono text-xl sm:text-2xl font-bold text-[#0F3460] tabular-nums tracking-tight">
                  {mpesaNumber}
                </p>
                {donation?.mpesaName && (
                  <p className="text-xs text-slate-600">
                    Titulaire : <span className="font-semibold">{donation.mpesaName}</span>
                  </p>
                )}
              </div>

              {/* Optional 3rd Mobile Money Operator */}
              {hasThirdMobile && (
                <div className="rounded-xl border border-amber-200/80 bg-gradient-to-br from-amber-50/50 to-white p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#B45309]">
                      {donation?.mobileMoneyProvider || 'Autre Mobile Money'}
                    </span>
                    {donation?.mobileMoneyNumber && (
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy('Autre Mobile Money', donation.mobileMoneyNumber)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#B45309] hover:bg-amber-50 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {copiedKey === 'Autre Mobile Money' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#1B6B4A]" />
                            <span className="text-[#1B6B4A]">Copié</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copier</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                  {donation?.mobileMoneyNumber && (
                    <p className="font-mono text-xl sm:text-2xl font-bold text-[#0F3460] tabular-nums tracking-tight">
                      {donation.mobileMoneyNumber}
                    </p>
                  )}
                  {donation?.mobileMoneyName && (
                    <p className="text-xs text-slate-600">
                      Titulaire : <span className="font-semibold">{donation.mobileMoneyName}</span>
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 2. VIREMENT BANCAIRE OFFICIEL */}
          {hasBankDetails ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-xl bg-[#0F3460]/10 text-[#0F3460] flex items-center justify-center shrink-0">
                    <Landmark className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#0F3460]">
                      Transfert bancaire officiel
                    </p>
                    <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#0F3460]">
                      Coordonnées bancaires OSEF-RDC
                    </h2>
                  </div>
                </div>
                {donation?.currency && (
                  <span className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-[#B45309] shrink-0">
                    {donation.currency}
                  </span>
                )}
              </div>

              <div>
                <CopyableRow
                  label="Nom de la banque"
                  value={donation?.bankName}
                  copiedKey={copiedKey}
                  onCopy={handleCopy}
                />
                <CopyableRow
                  label="Intitulé / Titulaire du compte"
                  value={donation?.accountHolder}
                  copiedKey={copiedKey}
                  onCopy={handleCopy}
                />
                <CopyableRow
                  label="Numéro de compte"
                  value={donation?.accountNumber}
                  mono
                  copiedKey={copiedKey}
                  onCopy={handleCopy}
                />
                <CopyableRow
                  label="IBAN"
                  value={donation?.iban}
                  mono
                  copiedKey={copiedKey}
                  onCopy={handleCopy}
                />
                <CopyableRow
                  label="Code SWIFT / BIC"
                  value={donation?.swiftBic}
                  mono
                  copiedKey={copiedKey}
                  onCopy={handleCopy}
                />
                <CopyableRow
                  label="Agence / Adresse bancaire"
                  value={donation?.branchAddress}
                  copiedKey={copiedKey}
                  onCopy={handleCopy}
                />
              </div>
            </div>
          ) : (
            <div className="bg-white border border-amber-200 rounded-2xl p-6 sm:p-8 shadow-sm">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2.5 max-w-2xl">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B45309]">
                    <Landmark className="w-4 h-4" />
                    Virement bancaire officiel
                  </div>
                  <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#0F3460]">
                    Coordonnées bancaires disponibles sur demande directe
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Pour un virement bancaire ou un financement institutionnel, contactez directement la Direction Exécutive d’OSEF-RDC afin de recevoir notre relevé d’identité bancaire (RIB).
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row md:flex-col gap-3 shrink-0">
                  <Link
                    to="/contact?type=partenariat"
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F3460] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0A2545] transition-colors whitespace-nowrap"
                  >
                    Demander le RIB bancaire
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <a
                    href={`mailto:${email}?subject=${encodeURIComponent('Demande de coordonnées bancaires pour un don — OSEF-RDC')}`}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-[#0F3460] hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    <Mail className="w-4 h-4 text-[#1B6B4A]" />
                    Écrire par email
                  </a>
                </div>
              </div>
            </div>
          )}

          {donation?.additionalNote && donation.additionalNote.trim() !== '' && (
            <div className="bg-[#0F3460] text-white rounded-2xl p-6 sm:p-7 flex items-start gap-4">
              <HeartHandshake className="w-6 h-6 text-[#F5B82E] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#F5B82E]">
                  Précision pour les donateurs
                </p>
                <p className="text-sm text-slate-100 leading-relaxed">{donation.additionalNote}</p>
              </div>
            </div>
          )}

          {/* Institutional Guarantee & Direct Contact */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-6 h-6 text-[#1B6B4A]" />
                <h3 className="font-serif text-xl font-semibold text-[#0F3460]">
                  Affectation & redevabilité des appuis
                </h3>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Chaque don reçu par OSEF-RDC appuie nos programmes documentés sur le terrain au Sud-Kivu et au Nord-Kivu : protection et réinsertion des enfants vulnérables, accompagnement juridique et économique des femmes, accès à l’éducation, santé communautaire et assistance humanitaire d’urgence.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-1">
                  <p className="text-xs font-semibold text-[#0F3460]">Reçu & suivi institutionnel</p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Après tout transfert Mobile Money ou bancaire, transmettez votre référence au secrétariat pour recevoir une confirmation officielle.
                  </p>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-1">
                  <p className="text-xs font-semibold text-[#0F3460]">Dons en nature & partenariats</p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Les appuis matériels (fournitures scolaires, kits d’hygiène, appui technique) sont coordonnés à Uvira et Bukavu.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-3">
                <Building2 className="w-6 h-6 text-[#D97706]" />
                <h3 className="font-serif text-xl font-semibold text-[#0F3460]">
                  Secrétariat & Direction Exécutive
                </h3>
              </div>
              <div className="space-y-3 text-sm text-slate-600">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#1B6B4A] shrink-0 mt-0.5" />
                  <span>{headquarters}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-[#1B6B4A] shrink-0" />
                  <a href={`mailto:${email}`} className="text-[#0F3460] font-medium hover:underline break-all">
                    {email}
                  </a>
                </div>
                <div className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-[#1B6B4A] shrink-0" />
                  <span className="tabular-nums font-medium text-[#0F3460]">{phone}</span>
                </div>
              </div>
              <div className="pt-2">
                <Link
                  to="/contact?type=partenariat"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B6B4A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15573C] transition-colors"
                >
                  Signaler un don ou proposer un appui
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
