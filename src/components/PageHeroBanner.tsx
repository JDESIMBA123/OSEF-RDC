import type { ReactNode } from 'react';
import { SafeImage } from './SafeImage';

interface PageHeroBannerProps {
  kicker: string;
  title: string;
  description: string;
  imageUrl: string;
  imageAlt: string;
  rightSlot?: ReactNode;
}

export function PageHeroBanner({
  kicker,
  title,
  description,
  imageUrl,
  imageAlt,
  rightSlot,
}: PageHeroBannerProps) {
  return (
    <section className="relative bg-[#0A192F] text-white pt-28 pb-10 md:pt-24 md:pb-12 lg:pt-26 lg:pb-14 overflow-hidden">
      <SafeImage
        src={imageUrl}
        alt={imageAlt}
        className="absolute inset-0 w-full h-full object-cover opacity-25"
        fallbackTitle={title}
      />
      <div
        className="absolute inset-0 bg-gradient-to-r from-[#071324]/95 via-[#0A192F]/88 to-[#0A192F]/75"
        aria-hidden="true"
      />
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {rightSlot ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-3.5">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#F5B82E]">
                {kicker}
              </p>
              <h1 className="font-serif text-3xl sm:text-5xl font-semibold leading-tight">
                {title}
              </h1>
              <p className="text-base text-slate-200 max-w-2xl leading-relaxed">
                {description}
              </p>
            </div>
            <div className="lg:col-span-5">{rightSlot}</div>
          </div>
        ) : (
          <div className="space-y-3.5 max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#F5B82E]">
              {kicker}
            </p>
            <h1 className="font-serif text-3xl sm:text-5xl font-semibold leading-tight">
              {title}
            </h1>
            <p className="text-base text-slate-200 max-w-2xl leading-relaxed">
              {description}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
