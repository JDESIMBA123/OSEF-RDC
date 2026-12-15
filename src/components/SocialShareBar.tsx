import { useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import {
  FacebookBrandIcon,
  LinkedInBrandIcon,
  WhatsAppBrandIcon,
  XBrandIcon,
} from './SocialBrandIcons';

interface SocialShareBarProps {
  title: string;
  url: string;
  excerpt?: string;
  compact?: boolean;
}

export function SocialShareBar({
  title,
  url,
  excerpt = '',
  compact = false,
}: SocialShareBarProps) {
  const [copied, setCopied] = useState(false);

  const shareText = excerpt ? `${title} — ${excerpt}` : title;
  const links = [
    {
      label: 'Facebook',
      icon: <FacebookBrandIcon className="w-3.5 h-3.5 text-[#1877F2] shrink-0" />,
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(title)}`,
      className: 'hover:border-[#1877F2]/40 hover:text-[#1877F2] hover:bg-[#1877F2]/5',
    },
    {
      label: 'WhatsApp',
      icon: <WhatsAppBrandIcon className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />,
      href: `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${url}`)}`,
      className: 'hover:border-[#16A34A]/40 hover:text-[#16A34A] hover:bg-[#16A34A]/5',
    },
    {
      label: 'LinkedIn',
      icon: <LinkedInBrandIcon className="w-3.5 h-3.5 text-[#0A66C2] shrink-0" />,
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
      className: 'hover:border-[#0A66C2]/40 hover:text-[#0A66C2] hover:bg-[#0A66C2]/5',
    },
    {
      label: 'X',
      icon: <XBrandIcon className="w-3 h-3 text-slate-900 shrink-0" />,
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(`${title}\n${url}`)}`,
      className: 'hover:border-slate-500 hover:text-slate-900 hover:bg-slate-100',
    },
  ];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text: excerpt || title, url });
      } catch {
        // User canceled native sheet
      }
    }
  };

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div className={`flex flex-wrap items-center ${compact ? 'gap-1.5' : 'gap-2'}`}>
      {!compact && (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 mr-1">
          <Share2 className="w-3.5 h-3.5 text-[#0F3460]" />
          Partager :
        </span>
      )}
      {links.map((item) => (
        <a
          key={item.label}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Partager sur ${item.label}`}
          className={`inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white ${
            compact ? 'px-2 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
          } font-medium text-slate-700 transition-colors whitespace-nowrap ${item.className}`}
        >
          {item.icon}
          <span>{item.label}</span>
        </a>
      ))}
      <button
        type="button"
        onClick={handleCopy}
        className={`inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white ${
          compact ? 'px-2 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
        } font-medium text-slate-700 hover:bg-slate-50 hover:text-[#0F3460] cursor-pointer whitespace-nowrap`}
        title="Copier le lien"
      >
        {copied ? (
          <>
            <Check className="w-3 h-3 text-[#1B6B4A]" />
            <span className="text-[#1B6B4A]">Copié</span>
          </>
        ) : (
          <>
            <Copy className="w-3 h-3" />
            <span>{compact ? 'Lien' : 'Copier le lien'}</span>
          </>
        )}
      </button>
      {canNativeShare && !compact && (
        <button
          type="button"
          onClick={handleNativeShare}
          className="inline-flex items-center gap-1 rounded-md border border-[#0F3460]/25 bg-[#0F3460]/5 px-3 py-1.5 text-xs font-medium text-[#0F3460] hover:bg-[#0F3460] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          <Share2 className="w-3 h-3" />
          Plus
        </button>
      )}
    </div>
  );
}
