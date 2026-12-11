import { useEffect, useState } from 'react';

const OFFICIAL_LOGO_PATH = '/assets/aistudio/LOGO_2a70fda1.jpeg';

interface BrandMarkProps {
  logoUrl?: string;
  acronym?: string;
  light?: boolean;
}

export function BrandMark({ logoUrl, acronym = 'OSEF-RDC', light = false }: BrandMarkProps) {
  const effectiveLogo = logoUrl && logoUrl.trim() !== '' ? logoUrl : OFFICIAL_LOGO_PATH;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [effectiveLogo]);

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
      {!imgFailed ? (
        <img
          src={effectiveLogo}
          alt={`Logo officiel ${acronym}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg object-contain bg-white p-0.5 border border-slate-200 shrink-0"
        />
      ) : (
        <svg
          width="32"
          height="32"
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="shrink-0"
        >
          <rect
            width="32"
            height="32"
            rx="6"
            fill={light ? '#FFFFFF' : '#0F3460'}
          />
          <path
            d="M16 6.5C11.3056 6.5 7.5 10.3056 7.5 15C7.5 20.6 13.4 24.6 16 26C18.6 24.6 24.5 20.6 24.5 15C24.5 10.3056 20.6944 6.5 16 6.5Z"
            stroke={light ? '#0F3460' : '#FFFFFF'}
            strokeWidth="1.6"
          />
          <circle
            cx="16"
            cy="14"
            r="3.2"
            fill="#1B6B4A"
            stroke={light ? '#0F3460' : '#FFFFFF'}
            strokeWidth="1.2"
          />
          <path
            d="M11.5 19.8C12.6 18.1 14.2 17.3 16 17.3C17.8 17.3 19.4 18.1 20.5 19.8"
            stroke="#D97706"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      )}
      <span
        className={`font-serif text-lg font-bold tracking-tight ${
          light ? 'text-white' : 'text-[#0F3460]'
        }`}
      >
        {acronym}
      </span>
    </span>
  );
}
