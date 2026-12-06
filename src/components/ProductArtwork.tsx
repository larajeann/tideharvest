import { useState } from 'react';
import { ProductCategory } from '../types';

interface ProductArtworkProps {
  imageUrl: string | null;
  artworkKey: string;
  category: ProductCategory;
  alt: string;
  className?: string;
}

function renderBotanicalMarineSvg(artworkKey: string, category: ProductCategory) {
  switch (artworkKey) {
    case 'dragonfruit':
      return (
        <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
          <rect width="320" height="240" fill="#F3F1EC" />
          <ellipse cx="160" cy="184" rx="82" ry="16" fill="#E3DFD6" />
          <path d="M108 136c0-38 24-66 52-66s52 28 52 66-22 48-52 48-52-10-52-48z" fill="#9D174D" />
          <path d="M122 82l-18-16 14 28M160 66l-8-22 16 18M198 84l20-16-12 28M112 132l-20-6 18 16M208 132l20-8-16 18" fill="#4D7C0F" />
          <ellipse cx="160" cy="142" rx="34" ry="38" fill="#BE185D" />
          <circle cx="150" cy="132" r="2" fill="#18181B" />
          <circle cx="166" cy="128" r="2" fill="#18181B" />
          <circle cx="158" cy="146" r="2" fill="#18181B" />
          <circle cx="170" cy="152" r="2" fill="#18181B" />
          <circle cx="146" cy="154" r="2" fill="#18181B" />
        </svg>
      );
    case 'citrus':
      return (
        <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
          <rect width="320" height="240" fill="#F3F1EC" />
          <ellipse cx="160" cy="184" rx="90" ry="15" fill="#E3DFD6" />
          <circle cx="140" cy="128" r="46" fill="#D97706" />
          <circle cx="140" cy="128" r="39" fill="#F59E0B" />
          <circle cx="198" cy="146" r="30" fill="#3F6212" />
          <circle cx="198" cy="146" r="24" fill="#65A30D" />
          <circle cx="198" cy="146" r="18" fill="#ECFCCB" />
          <path d="M198 128v36M180 146h36M185 133l26 26M211 133l-26 26" stroke="#65A30D" strokeWidth="1.5" />
          <path d="M140 82c12-16 30-16 38-6-12 10-26 12-38 6z" fill="#15803D" />
        </svg>
      );
    case 'kale':
      return (
        <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
          <rect width="320" height="240" fill="#EFF3EE" />
          <ellipse cx="160" cy="186" rx="86" ry="14" fill="#DCE4DB" />
          <path d="M160 176V84" stroke="#166534" strokeWidth="4" strokeLinecap="round" />
          <path d="M160 154c-38-8-56-34-44-58 14-20 44-4 44 24z" fill="#14532D" />
          <path d="M160 148c38-10 54-36 42-60-14-18-42-2-42 26z" fill="#15803D" />
          <path d="M160 120c-30-14-38-42-22-58 16-12 36 8 22 38z" fill="#166534" />
          <path d="M160 116c28-14 38-40 22-56-16-12-34 8-22 36z" fill="#22C55E" opacity="0.85" />
          <circle cx="218" cy="152" r="20" fill="#4D7C0F" opacity="0.9" />
          <path d="M218 172v-28" stroke="#ECFCCB" strokeWidth="1.5" />
        </svg>
      );
    case 'saladmix':
      return (
        <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
          <rect width="320" height="240" fill="#EFF3EE" />
          <ellipse cx="160" cy="184" rx="92" ry="15" fill="#DCE4DB" />
          <path d="M96 144c0 24 28 38 64 38s64-14 64-38H96z" fill="#FFFFFF" stroke="#D4D4D8" strokeWidth="2" />
          <path d="M110 142c-6-26 14-46 32-34 10-22 36-20 40 2 18-12 38 10 26 32H110z" fill="#15803D" />
          <path d="M126 142c4-18 22-26 34-12 12-14 32-8 34 12h-68z" fill="#84CC16" opacity="0.85" />
          <circle cx="144" cy="128" r="7" fill="#7F1D1D" opacity="0.7" />
          <circle cx="178" cy="124" r="6" fill="#7F1D1D" opacity="0.7" />
        </svg>
      );
    case 'prawns':
      return (
        <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
          <rect width="320" height="240" fill="#EAF0F2" />
          <ellipse cx="160" cy="186" rx="96" ry="16" fill="#D5E0E4" />
          <path d="M98 134c18-32 68-42 96-18 18 14 14 36-6 44-16 6-34-4-28-18" fill="none" stroke="#0F4C5C" strokeWidth="16" strokeLinecap="round" />
          <path d="M104 134c16-28 60-36 86-16" fill="none" stroke="#E07A5F" strokeWidth="10" strokeLinecap="round" />
          <path d="M138 158c16-24 58-32 82-12 14 12 10 30-6 36" fill="none" stroke="#1E3A5F" strokeWidth="14" strokeLinecap="round" />
          <path d="M98 134l-18 10M98 134l-16-8M138 158l-16 8" stroke="#0F4C5C" strokeWidth="2.5" strokeLinecap="round" />
          <polygon points="150,174 162,168 168,178" fill="#FFFFFF" opacity="0.8" />
          <polygon points="184,178 196,170 202,180" fill="#FFFFFF" opacity="0.8" />
        </svg>
      );
    case 'crab':
      return (
        <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
          <rect width="320" height="240" fill="#EAF0F2" />
          <ellipse cx="160" cy="186" rx="90" ry="15" fill="#D5E0E4" />
          <ellipse cx="160" cy="134" rx="48" ry="34" fill="#1D4ED8" opacity="0.85" />
          <ellipse cx="160" cy="132" rx="40" ry="26" fill="#0F4C5C" />
          <path d="M114 114c-20-20-18-38-4-46 10 8 8 22 4 28M206 114c20-20 18-38 4-46-10 8-8 22-4 28" fill="none" stroke="#0F4C5C" strokeWidth="8" strokeLinecap="round" />
          <path d="M114 138l-32 10M118 150l-28 18M206 138l32 10M202 150l28 18" stroke="#1E40AF" strokeWidth="5" strokeLinecap="round" />
          <circle cx="144" cy="102" r="4" fill="#18181B" />
          <circle cx="176" cy="102" r="4" fill="#18181B" />
        </svg>
      );
    case 'tuna':
      return (
        <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
          <rect width="320" height="240" fill="#EAF0F2" />
          <ellipse cx="160" cy="184" rx="96" ry="14" fill="#D5E0E4" />
          <path d="M84 146l34-48h104l14 48-28 24H96z" fill="#9F1239" />
          <path d="M118 98h104l14 48h-124z" fill="#BE123C" />
          <path d="M108 120h116M102 134h126" stroke="#FDA4AF" strokeWidth="2.5" strokeDasharray="8 6" />
          <rect x="86" y="164" width="148" height="10" rx="2" fill="#334155" />
        </svg>
      );
    case 'driedsquid':
      return (
        <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
          <rect width="320" height="240" fill="#F4EFE6" />
          <ellipse cx="160" cy="186" rx="88" ry="14" fill="#E3DACB" />
          <path d="M160 66l32 42-12 46h-40l-12-46z" fill="#B45309" />
          <path d="M160 72l22 34-8 42h-28l-8-42z" fill="#D97706" />
          <path d="M144 154l-8 30M154 154l-2 32M166 154l2 32M176 154l8 30" stroke="#92400E" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
    case 'smokedfish':
      return (
        <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
          <rect width="320" height="240" fill="#F4EFE6" />
          <ellipse cx="160" cy="186" rx="94" ry="14" fill="#E3DACB" />
          <path d="M84 128c32-24 96-24 134 0-38 24-102 24-134 0z" fill="#92400E" />
          <path d="M214 128l26-18v36z" fill="#78350F" />
          <path d="M116 116l16 24M144 114l16 28M172 116l14 24" stroke="#FCD34D" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    default: {
      const bg =
        category === 'Wet Seafood'
          ? '#EAF0F2'
          : category === 'Dry Seafood'
          ? '#F4EFE6'
          : category === 'Vegetables'
          ? '#EFF3EE'
          : '#F3F1EC';
      const accent =
        category === 'Wet Seafood'
          ? '#0F4C5C'
          : category === 'Dry Seafood'
          ? '#92400E'
          : '#14532D';
      return (
        <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
          <rect width="320" height="240" fill={bg} />
          <circle cx="160" cy="120" r="46" fill={accent} opacity="0.14" />
          <circle cx="160" cy="120" r="24" fill={accent} opacity="0.85" />
        </svg>
      );
    }
  }
}

export function ProductArtwork({ imageUrl, artworkKey, category, alt, className = '' }: ProductArtworkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imageUrl && !imgFailed) {
    return (
      <img
        src={imageUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  return (
    <div className={`w-full h-full flex items-center justify-center ${className}`}>
      {renderBotanicalMarineSvg(artworkKey, category)}
    </div>
  );
}
