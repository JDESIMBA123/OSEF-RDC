import { useEffect, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, FileDown, User } from 'lucide-react';
import { PublicLayout } from '../components/Layout';
import { SafeImage } from '../components/SafeImage';
import { SeoHead } from '../components/SeoHead';
import { SocialShareBar } from '../components/SocialShareBar';
import { useSiteData } from '../context/SiteContext';

export function ArticleDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data, loading } = useSiteData();
  const trackedSlugRef = useRef<string | null>(null);

  const article = data?.articles.find((a) => a.slug === slug);
  const category = data?.categories.find((c) => c.id === article?.categoryId);
  const attachedDoc = data?.documents.find((d) => d.id === article?.documentId);
  const similarArticles = (data?.articles || [])
    .filter((a) => a.id !== article?.id)
    .slice(0, 3);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const currentUrl = article ? `${origin}/publications/${article.slug}` : '';

  useEffect(() => {
    if (!article?.slug) return;
    if (trackedSlugRef.current === article.slug) return;
    trackedSlugRef.current = article.slug;

    fetch(`/api/public/articles/${encodeURIComponent(article.slug)}/view`, {
      method: 'POST',
    }).catch(() => {});
  }, [article?.slug]);

  if (!loading && !article) {
    return (
      <PublicLayout>
        <div className="max-w-3xl mx-auto px-4 py-24 text-center space-y-4">
          <h1 className="font-serif text-3xl font-semibold text-[#0F3460]">
            Publication introuvable
          </h1>
          <Link
            to="/publications"
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F3460] px-5 py-2.5 text-sm font-semibold text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour aux publications
          </Link>
        </div>
      </PublicLayout>
    );
  }

  return (
    <PublicLayout>
      <SeoHead
        title={article?.seoTitle || `${article?.title || 'Publication'} — OSEF-RDC`}
        description={article?.seoDescription || article?.excerpt || 'Publication officielle OSEF-RDC.'}
      />

      {article && (
        <article className="py-12 lg:py-16 bg-[#F8FAFC]">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <Link
              to="/publications"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F3460] hover:text-[#1B6B4A]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Toutes les publications
            </Link>

            <header className="space-y-4">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#1B6B4A]">
                {category?.name || 'Publication'}
              </p>
              <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[#0F3460] leading-tight">
                {article.title}
              </h1>
              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-slate-500">
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Calendar className="w-4 h-4" />
                    {article.publishedAt}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1.5">
                    <User className="w-4 h-4" />
                    {article.authorName}
                  </span>
                </div>

                <SocialShareBar
                  title={article.title}
                  url={currentUrl}
                  excerpt={article.excerpt}
                  compact
                />
              </div>
            </header>

            {article.coverImageUrl && (
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-900/5 flex items-center justify-center">
                <SafeImage
                  src={article.coverImageUrl}
                  alt={article.title}
                  className="w-full max-h-[540px] object-contain"
                  fallbackTitle={article.title}
                />
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 space-y-8">
              <div className="prose max-w-2xl text-slate-700 leading-relaxed whitespace-pre-line text-base first-letter:text-5xl first-letter:font-serif first-letter:font-semibold first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:text-[#0F3460]">
                {article.content}
              </div>

              {attachedDoc && (
                <div className="border-t border-slate-200 pt-6">
                  <a
                    href={attachedDoc.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2.5 rounded-lg bg-[#1B6B4A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#15573C] transition-colors"
                  >
                    <FileDown className="w-4 h-4" />
                    Télécharger le document PDF ({attachedDoc.title})
                  </a>
                </div>
              )}

              {/* Social Share: Facebook, WhatsApp, LinkedIn, X, Copier le lien */}
              <div className="border-t border-slate-200 pt-6">
                <SocialShareBar
                  title={article.title}
                  url={currentUrl}
                  excerpt={article.excerpt}
                />
              </div>
            </div>

            {similarArticles.length > 0 && (
              <section className="pt-4 space-y-4">
                <h2 className="font-serif text-2xl font-semibold text-[#0F3460]">
                  Articles similaires
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {similarArticles.map((sim) => (
                    <Link
                      key={sim.id}
                      to={`/publications/${sim.slug}`}
                      className="bg-white border border-slate-200 rounded-xl p-4 hover:border-[#0F3460]/40 transition-colors space-y-2"
                    >
                      <p className="text-xs text-slate-500 tabular-nums">{sim.publishedAt}</p>
                      <h3 className="font-serif text-base font-semibold text-[#0F3460]">
                        {sim.title}
                      </h3>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        </article>
      )}
    </PublicLayout>
  );
}
