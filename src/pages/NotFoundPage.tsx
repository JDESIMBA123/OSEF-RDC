import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PublicLayout } from '../components/Layout';
import { SeoHead } from '../components/SeoHead';

export function NotFoundPage() {
  return (
    <PublicLayout>
      <SeoHead
        title="Page introuvable — OSEF-RDC"
        description="La page demandée n'existe pas ou a été déplacée."
      />
      <section className="py-24 bg-[#F8FAFC]">
        <div className="max-w-xl mx-auto px-4 text-center space-y-5">
          <p className="font-mono text-sm text-[#1B6B4A]">Erreur 404</p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0F3460]">
            Page introuvable
          </h1>
          <p className="text-sm text-slate-600">
            L’adresse demandée ne correspond à aucune rubrique du site d’OSEF-RDC.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F3460] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0A2545]"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour à l’accueil
          </Link>
        </div>
      </section>
    </PublicLayout>
  );
}
