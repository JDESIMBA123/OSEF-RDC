import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Calendar, Search } from 'lucide-react';
import { PublicLayout } from '../components/Layout';
import { PageHeroBanner } from '../components/PageHeroBanner';
import { SafeImage } from '../components/SafeImage';
import { SeoHead } from '../components/SeoHead';
import { SocialShareBar } from '../components/SocialShareBar';
import { useSiteData } from '../context/SiteContext';

export function PublicationsPage() {
  const { data, loading } = useSiteData();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [query, setQuery] = useState('');

  const articles = data?.articles || [];
  const categories = data?.categories || [];
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((art) => {
      if (selectedCategory !== 'all' && art.categoryId !== selectedCategory) return false;
      if (q) {
        return (
          art.title.toLowerCase().includes(q) ||
          art.excerpt.toLowerCase().includes(q) ||
          art.content.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [articles, selectedCategory, query]);

  return (
    <PublicLayout overlayHeader>
      <SeoHead
        title="Réalisations et publications — OSEF-RDC"
        description="Réalisations de terrain, articles, communiqués, rapports, études et campagnes de sensibilisation d'OSEF-RDC."
      />

      <PageHeroBanner
        kicker="Actions documentées & Centre éditorial"
        title="Réalisations & Publications"
        description="Retrouvez nos réalisations sur le terrain, articles, communiqués officiels, rapports, études et actions de sensibilisation d’OSEF-RDC."
        imageUrl="/src/assets/images/osef-official/reunion-equipe.jpg"
        imageAlt="Concertation de l'équipe éditoriale OSEF-RDC"
      />

      <section className="py-12 lg:py-16 bg-[#F8FAFC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === 'all'
                    ? 'bg-white text-[#0F3460] shadow-sm'
                    : 'text-slate-600 hover:text-[#0F3460]'
                }`}
              >
                Tout
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === cat.id
                      ? 'bg-white text-[#0F3460] shadow-sm'
                      : 'text-slate-600 hover:text-[#0F3460]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher une publication..."
                aria-label="Rechercher une publication"
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F3460] focus:outline-none"
              />
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : filtered.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filtered.map((art) => {
                const cat = categories.find((c) => c.id === art.categoryId);
                const artUrl = `${origin}/publications/${art.slug}`;
                return (
                  <article
                    key={art.id}
                    className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-[#0F3460]/40 transition-colors"
                  >
                    <Link
                      to={`/publications/${art.slug}`}
                      className="aspect-[16/10] bg-slate-100 overflow-hidden block"
                    >
                      <SafeImage
                        src={art.coverImageUrl}
                        alt={art.title}
                        className="w-full h-full object-cover object-top"
                        fallbackTitle={art.title}
                      />
                    </Link>
                    <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                      <Link to={`/publications/${art.slug}`} className="space-y-2 block">
                        <p className="text-xs text-slate-500 flex items-center gap-2">
                          <span>{cat?.name || 'Publication'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Calendar className="w-3 h-3" />
                            {art.publishedAt}
                          </span>
                        </p>
                        <h2 className="font-serif text-xl font-semibold text-[#0F3460] group-hover:text-[#1B6B4A]">
                          {art.title}
                        </h2>
                        <p className="text-sm text-slate-600 line-clamp-3">{art.excerpt}</p>
                      </Link>

                      <div className="space-y-3 pt-2 border-t border-slate-100">
                        <Link
                          to={`/publications/${art.slug}`}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F3460] hover:text-[#1B6B4A]"
                        >
                          Lire la publication
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                        <SocialShareBar
                          title={art.title}
                          url={artUrl}
                          excerpt={art.excerpt}
                          compact
                        />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto space-y-4">
              <BookOpen className="w-10 h-10 text-[#0F3460]/70 mx-auto" />
              <h2 className="font-serif text-2xl font-semibold text-[#0F3460]">
                {articles.length === 0
                  ? 'Aucune publication enregistrée pour le moment'
                  : 'Aucun résultat pour cette recherche'}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {articles.length === 0
                  ? 'Les articles, communiqués, rapports et études publiés par l’équipe communication dans le back-office apparaîtront ici.'
                  : 'Modifiez vos termes de recherche ou sélectionnez une autre catégorie.'}
              </p>
            </div>
          )}
        </div>
      </section>
    </PublicLayout>
  );
}
