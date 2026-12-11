import { useState } from 'react';
import { Shield } from 'lucide-react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0F3460]/10 via-slate-100 to-[#1B6B4A]/15 text-slate-600 p-6 text-center ${className}`}
      >
        <Shield className="w-8 h-8 text-[#0F3460]/60 mb-2" strokeWidth={1.5} />
        <span className="text-xs font-medium text-slate-600 max-w-[22ch] leading-snug">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
}
