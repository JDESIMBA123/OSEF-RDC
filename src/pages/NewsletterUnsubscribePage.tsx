import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { PublicLayout } from '../components/Layout';
import { SeoHead } from '../components/SeoHead';

export function NewsletterUnsubscribePage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') || '';
  const [email, setEmail] = useState('');
  const [token] = useState(initialToken);
  const [status, setStatus] = useState<'idle' | 'loading' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatus('loading');
    try {
      const res = await fetch('/api/public/newsletter/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token || undefined, email: email || undefined }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Impossible de traiter votre demande.');
        setStatus('idle');
        return;
      }
      setStatus('done');
    } catch {
      setError('Erreur réseau.');
      setStatus('idle');
    }
  };

  return (
    <PublicLayout>
      <SeoHead
        title="Désinscription newsletter — OSEF-RDC"
        description="Gérez votre abonnement à la lettre d'information d'OSEF-RDC."
      />

      <section className="py-16 lg:py-24 bg-[#F8FAFC]">
        <div className="max-w-lg mx-auto px-4">
          <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-6">
            <h1 className="font-serif text-2xl font-semibold text-[#0F3460]">
              Gestion de l’abonnement newsletter
            </h1>

            {status === 'done' ? (
              <div className="bg-[#E8F3EE] border border-[#1B6B4A]/25 rounded-lg p-5 space-y-3">
                <div className="flex items-center gap-2 text-[#1B6B4A] font-semibold text-sm">
                  <CheckCircle2 className="w-5 h-5" />
                  Désinscription confirmée
                </div>
                <p className="text-xs text-slate-600">
                  Vous ne recevrez plus les envois de la lettre d’information d’OSEF-RDC.
                </p>
                <Link to="/" className="inline-block text-xs font-semibold text-[#0F3460] underline">
                  Retour à l’accueil
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <p className="text-sm text-slate-600">
                  Confirmez votre souhait de vous désinscrire de la lettre d’information OSEF-RDC.
                </p>
                {!token && (
                  <div>
                    <label htmlFor="unsub-email" className="block text-xs font-medium text-slate-700 mb-1">
                      Adresse email inscrite
                    </label>
                    <input
                      id="unsub-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nom@organisation.org"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0F3460] focus:outline-none"
                    />
                  </div>
                )}

                {error && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={status === 'loading'}
                  className="rounded-lg bg-[#0F3460] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0A2545] cursor-pointer"
                >
                  {status === 'loading' ? 'Traitement...' : 'Confirmer la désinscription'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
