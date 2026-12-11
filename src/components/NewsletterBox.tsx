import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Mail } from 'lucide-react';

interface NewsletterBoxProps {
  compact?: boolean;
}

export function NewsletterBox({ compact = false }: NewsletterBoxProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState(''); // Honeypot
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ message: string; token: string } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/public/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, consent, website }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
        unsubscribeToken?: string;
      };
      if (!res.ok) {
        setError(data.error || "Erreur lors de l'inscription.");
        return;
      }
      setSuccess({
        message: data.message || 'Inscription confirmée.',
        token: data.unsubscribeToken || '',
      });
      setFullName('');
      setEmail('');
      setConsent(false);
    } catch {
      setError('Impossible de contacter le serveur. Veuillez réessayer.');
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="bg-[#E8F3EE] border border-[#1B6B4A]/25 rounded-xl p-6 text-slate-800">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-[#1B6B4A] shrink-0 mt-0.5" />
          <div className="space-y-2">
            <p className="font-semibold text-sm text-[#0F3460]">{success.message}</p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Conformément à notre engagement de protection des données, vous pouvez gérer ou annuler votre abonnement à tout moment.
            </p>
            <Link
              to={
                success.token
                  ? `/newsletter/desinscription?token=${encodeURIComponent(success.token)}`
                  : '/newsletter/desinscription'
              }
              className="inline-block text-xs font-medium text-[#0F3460] underline hover:text-[#1B6B4A]"
            >
              Gérer ou se désinscrire
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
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

      <div className={compact ? 'space-y-3' : 'grid grid-cols-1 sm:grid-cols-2 gap-3'}>
        <div>
          <label htmlFor="nl-name" className="block text-xs font-medium text-slate-700 mb-1">
            Nom / Organisation (optionnel)
          </label>
          <input
            id="nl-name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Votre nom ou institution"
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F3460] focus:outline-none focus:ring-2 focus:ring-[#0F3460]/15"
          />
        </div>
        <div>
          <label htmlFor="nl-email" className="block text-xs font-medium text-slate-700 mb-1">
            Adresse email *
          </label>
          <input
            id="nl-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nom@organisation.org"
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F3460] focus:outline-none focus:ring-2 focus:ring-[#0F3460]/15"
          />
        </div>
      </div>

      <label className="flex items-start gap-2.5 cursor-pointer">
        <input
          type="checkbox"
          required
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-1 h-4 w-4 rounded border-slate-300 text-[#0F3460] focus:ring-[#0F3460]"
        />
        <span className="text-xs text-slate-600 leading-relaxed">
          J’accepte de recevoir les publications, rapports et actualités institutionnelles d’OSEF-RDC. Mes données restent strictement confidentielles et ne sont jamais partagées à des tiers.
        </span>
      </label>

      {error && (
        <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F3460] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#0A2545] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Mail className="w-4 h-4" />
          {submitting ? 'Enregistrement...' : 'S’inscrire à la newsletter'}
        </button>

        <Link
          to="/newsletter/desinscription"
          className="text-xs text-slate-500 hover:text-[#0F3460] underline"
        >
          Désinscription
        </Link>
      </div>
    </form>
  );
}
