import { useState } from 'react';
import { Package } from 'lucide-react';
import type { CanonicalProduct } from '../types/mtc';

interface ProductImageProps {
  product: Pick<CanonicalProduct, 'title' | 'sku' | 'imageUrl' | 'imageKind' | 'medicalClass'>;
  className?: string;
}

export function ProductImage({ product, className = 'w-full h-full' }: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  if (product.imageKind === 'medical_svg') {
    return (
      <div
        className={`${className} flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 select-none overflow-hidden`}
        role="img"
        aria-label={product.title}
      >
        <svg viewBox="0 0 240 160" className="w-4/5 h-4/5 max-w-[200px]" fill="none">
          <rect x="34" y="24" width="172" height="112" rx="8" className="stroke-slate-400 dark:stroke-slate-500 fill-white dark:fill-slate-900" strokeWidth="1.5" />
          <rect x="52" y="42" width="88" height="48" rx="4" className="fill-slate-100 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="1" />
          <path
            d="M58 68 H74 L80 54 L88 80 L94 60 L100 68 H134"
            className="stroke-red-700 dark:stroke-red-400"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="170" cy="58" r="12" className="stroke-slate-400 dark:stroke-slate-500" strokeWidth="1.5" />
          <circle cx="170" cy="58" r="4" className="fill-slate-500 dark:fill-slate-400" />
          <rect x="156" y="80" width="28" height="10" rx="2" className="fill-slate-200 dark:fill-slate-700" />
          <line x1="52" y1="108" x2="112" y2="108" className="stroke-slate-300 dark:stroke-slate-600" strokeWidth="2" />
          <line x1="52" y1="118" x2="90" y2="118" className="stroke-slate-300 dark:stroke-slate-600" strokeWidth="2" />
          <text x="150" y="118" className="fill-red-700 dark:fill-red-400 font-mono" fontSize="9" fontWeight="600">
            CE 2274
          </text>
        </svg>
      </div>
    );
  }

  if (!product.imageUrl || failed) {
    return (
      <div
        className={`${className} flex flex-col items-center justify-center gap-1.5 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 p-3 text-center`}
      >
        <Package className="w-5 h-5 opacity-70" />
        <span className="text-[11px] font-mono truncate max-w-full">{product.sku}</span>
      </div>
    );
  }

  return (
    <img
      src={product.imageUrl}
      alt={product.title}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} object-cover`}
    />
  );
}
