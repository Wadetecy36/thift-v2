import { useLayoutEffect, useRef, useState } from 'react';
import { loadedImageCache } from '../lib/imageCache';
import { GarmentArtSpec } from '../types/marketplace';

interface ProductMediaProps {
  imageUrl?: string;
  garmentArt: GarmentArtSpec;
  title: string;
  className?: string;
  cropMode?: 'full' | 'detail' | 'texture';
  loading?: 'lazy' | 'eager';
}

export function GarmentStudioSvg({
  garmentArt,
  cropMode = 'full',
  bgColor = 'var(--th-stone)',
}: {
  garmentArt: GarmentArtSpec;
  cropMode?: 'full' | 'detail' | 'texture';
  bgColor?: string;
}) {
  const { silhouette, primaryColor, secondaryColor = primaryColor, accentColor = '#E5E3DA', pattern } = garmentArt;
  const viewBox =
    cropMode === 'detail'
      ? '45 35 150 110'
      : cropMode === 'texture'
        ? '65 55 110 85'
        : '0 0 240 180';

  const renderShape = () => {
    switch (silhouette) {
      case 'jacket':
        return (
          <g>
            {/* Sleeves */}
            <path d="M72 34 L34 72 L48 122 L68 118 L70 72 Z" fill={pattern === 'colorblock' ? secondaryColor : primaryColor} stroke="#242824" strokeOpacity="0.14" strokeWidth="1.5" />
            <path d="M168 34 L206 72 L192 122 L172 118 L170 72 Z" fill={pattern === 'colorblock' ? secondaryColor : primaryColor} stroke="#242824" strokeOpacity="0.14" strokeWidth="1.5" />
            {/* Body */}
            <path d="M72 34 L168 34 L172 146 L68 146 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.14" strokeWidth="1.5" />
            {pattern === 'colorblock' && (
              <path d="M100 34 L140 34 L132 146 L108 146 Z" fill={accentColor} opacity="0.92" />
            )}
            {pattern === 'striped' && (
              <>
                <line x1="42" y1="80" x2="68" y2="62" stroke={secondaryColor} strokeWidth="4" />
                <line x1="198" y1="80" x2="172" y2="62" stroke={secondaryColor} strokeWidth="4" />
              </>
            )}
            {/* Collar */}
            <path d="M96 34 L120 52 L144 34 L136 24 L104 24 Z" fill={secondaryColor} stroke="#242824" strokeOpacity="0.15" strokeWidth="1.2" />
            {/* Center zipper / button placket */}
            <line x1="120" y1="52" x2="120" y2="146" stroke={accentColor} strokeWidth="2.5" />
            {/* Chest pockets */}
            <rect x="80" y="64" width="26" height="24" rx="2" fill={secondaryColor} opacity="0.35" stroke="#242824" strokeOpacity="0.15" />
            <rect x="134" y="64" width="26" height="24" rx="2" fill={secondaryColor} opacity="0.35" stroke="#242824" strokeOpacity="0.15" />
            {/* Cuffs & waist */}
            <rect x="68" y="138" width="104" height="8" rx="1" fill={secondaryColor} opacity="0.55" />
          </g>
        );
      case 'hoodie':
        return (
          <g>
            <path d="M74 42 L36 78 L50 128 L72 122 L74 78 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.14" strokeWidth="1.5" />
            <path d="M166 42 L204 78 L190 128 L168 122 L166 78 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.14" strokeWidth="1.5" />
            <path d="M74 42 L166 42 L168 148 L72 148 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.14" strokeWidth="1.5" />
            <path d="M94 42 C94 20, 146 20, 146 42 C136 52, 104 52, 94 42 Z" fill={secondaryColor} stroke="#242824" strokeOpacity="0.15" strokeWidth="1.3" />
            <line x1="120" y1="50" x2="120" y2="148" stroke={accentColor} strokeWidth="2" />
            <path d="M84 114 L156 114 L160 138 L80 138 Z" fill={secondaryColor} opacity="0.45" />
          </g>
        );
      case 'tshirt':
      case 'jersey':
        return (
          <g>
            <path d="M74 34 L36 62 L52 88 L74 74 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.14" strokeWidth="1.5" />
            <path d="M166 34 L204 62 L188 88 L166 74 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.14" strokeWidth="1.5" />
            <path d="M74 34 L166 34 L168 148 L72 148 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.14" strokeWidth="1.5" />
            {pattern === 'striped' && (
              <g opacity="0.75">
                <rect x="86" y="34" width="12" height="114" fill={secondaryColor} />
                <rect x="114" y="34" width="12" height="114" fill={secondaryColor} />
                <rect x="142" y="34" width="12" height="114" fill={secondaryColor} />
              </g>
            )}
            <path d="M100 34 Q120 50 140 34" fill="none" stroke={secondaryColor} strokeWidth="4" />
            {silhouette === 'tshirt' ? (
              <rect x="128" y="60" width="22" height="16" rx="2" fill={accentColor} opacity="0.85" />
            ) : (
              <path d="M98 34 L120 52 L142 34" fill={accentColor} opacity="0.8" />
            )}
          </g>
        );
      case 'shirt':
        return (
          <g>
            <path d="M74 36 L38 66 L54 92 L74 78 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.14" strokeWidth="1.5" />
            <path d="M166 36 L202 66 L186 92 L166 78 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.14" strokeWidth="1.5" />
            <path d="M74 36 L166 36 L166 146 L74 146 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.14" strokeWidth="1.5" />
            {pattern === 'plaid' && (
              <g opacity="0.35">
                <rect x="74" y="64" width="92" height="10" fill={secondaryColor} />
                <rect x="74" y="102" width="92" height="10" fill={secondaryColor} />
                <rect x="92" y="36" width="10" height="110" fill={secondaryColor} />
                <rect x="136" y="36" width="10" height="110" fill={secondaryColor} />
              </g>
            )}
            <path d="M98 36 L120 56 L142 36 L134 26 L106 26 Z" fill={secondaryColor} opacity="0.4" stroke="#242824" strokeOpacity="0.18" />
            <line x1="120" y1="54" x2="120" y2="146" stroke="#242824" strokeOpacity="0.15" strokeWidth="1.5" />
            <circle cx="120" cy="68" r="2.2" fill={accentColor} />
            <circle cx="120" cy="88" r="2.2" fill={accentColor} />
            <circle cx="120" cy="108" r="2.2" fill={accentColor} />
            <circle cx="120" cy="128" r="2.2" fill={accentColor} />
            <rect x="130" y="62" width="22" height="24" rx="2" fill={secondaryColor} opacity="0.22" stroke="#242824" strokeOpacity="0.12" />
          </g>
        );
      case 'dress':
        return (
          <g>
            <path d="M90 28 L150 28 L142 74 L98 74 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.14" strokeWidth="1.5" />
            <path d="M90 28 L66 56 L82 68 L94 50 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.14" strokeWidth="1.5" />
            <path d="M150 28 L174 56 L158 68 L146 50 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.14" strokeWidth="1.5" />
            <path d="M98 74 L142 74 L168 156 L72 156 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.14" strokeWidth="1.5" />
            <rect x="96" y="72" width="48" height="7" rx="2" fill={secondaryColor} />
            <path d="M104 28 L120 50 L136 28" fill="none" stroke={secondaryColor} strokeWidth="2" />
          </g>
        );
      case 'skirt':
        return (
          <g>
            <rect x="86" y="34" width="68" height="10" rx="2" fill={secondaryColor} />
            <path d="M86 44 L154 44 L176 150 L64 150 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.14" strokeWidth="1.5" />
            <line x1="102" y1="44" x2="88" y2="150" stroke={secondaryColor} strokeOpacity="0.35" strokeWidth="1.5" />
            <line x1="120" y1="44" x2="120" y2="150" stroke={secondaryColor} strokeOpacity="0.35" strokeWidth="1.5" />
            <line x1="138" y1="44" x2="152" y2="150" stroke={secondaryColor} strokeOpacity="0.35" strokeWidth="1.5" />
          </g>
        );
      case 'trousers':
        return (
          <g>
            <path d="M82 26 L158 26 L166 154 L128 154 L120 78 L112 154 L74 154 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.15" strokeWidth="1.5" />
            <rect x="82" y="26" width="76" height="10" fill={secondaryColor} />
            <rect x="74" y="84" width="22" height="24" rx="2" fill={secondaryColor} opacity="0.55" />
            <rect x="144" y="84" width="22" height="24" rx="2" fill={secondaryColor} opacity="0.55" />
            <circle cx="120" cy="31" r="2.2" fill={accentColor} />
          </g>
        );
      case 'shorts':
        return (
          <g>
            <path d="M76 44 L164 44 L174 128 L128 128 L120 88 L112 128 L66 128 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.15" strokeWidth="1.5" />
            <rect x="76" y="44" width="88" height="11" fill={secondaryColor} />
            <line x1="120" y1="55" x2="120" y2="86" stroke="#242824" strokeOpacity="0.18" strokeWidth="1.5" />
          </g>
        );
      case 'sneakers':
      case 'loafers':
      case 'sandals':
        return (
          <g>
            {/* Left/back shoe */}
            <path d="M46 108 L86 72 L114 78 L142 104 L182 108 C192 109 194 126 184 128 L44 128 C38 126 38 112 46 108 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.18" strokeWidth="1.5" />
            {/* Sole */}
            <path d="M42 124 L188 124 L186 136 L44 136 Z" fill={silhouette === 'sneakers' ? accentColor : secondaryColor} stroke="#242824" strokeOpacity="0.15" />
            {/* Overlay panel */}
            <path d="M88 86 L124 92 L134 118 L78 118 Z" fill={secondaryColor} opacity="0.9" />
            {/* Laces or strap */}
            {silhouette === 'sneakers' ? (
              <g stroke={accentColor} strokeWidth="2.5" strokeLinecap="round">
                <line x1="112" y1="84" x2="126" y2="80" />
                <line x1="122" y1="92" x2="136" y2="88" />
                <line x1="132" y1="100" x2="146" y2="96" />
              </g>
            ) : (
              <rect x="108" y="88" width="28" height="9" rx="3" fill={accentColor} />
            )}
          </g>
        );
      case 'bag':
        return (
          <g>
            <path d="M86 62 C86 24, 154 24, 154 62" fill="none" stroke={secondaryColor} strokeWidth="6" strokeLinecap="round" />
            <rect x="64" y="60" width="112" height="84" rx="12" fill={primaryColor} stroke="#242824" strokeOpacity="0.16" strokeWidth="1.5" />
            <path d="M64 72 Q120 112 176 72 L176 64 Q120 60 64 64 Z" fill={secondaryColor} opacity="0.65" />
            <rect x="112" y="92" width="16" height="22" rx="3" fill={accentColor} />
          </g>
        );
      case 'tote':
        return (
          <g>
            <path d="M90 66 C90 30, 150 30, 150 66" fill="none" stroke={secondaryColor} strokeWidth="7" strokeLinecap="round" />
            <path d="M70 64 L170 64 L162 146 L78 146 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.16" strokeWidth="1.5" />
            <rect x="98" y="92" width="44" height="32" rx="2" fill={accentColor} opacity="0.7" stroke="#242824" strokeOpacity="0.12" />
          </g>
        );
      case 'backpack':
        return (
          <g>
            <path d="M104 38 C104 22, 136 22, 136 38" fill="none" stroke={secondaryColor} strokeWidth="5" />
            <rect x="74" y="38" width="92" height="108" rx="18" fill={primaryColor} stroke="#242824" strokeOpacity="0.16" strokeWidth="1.5" />
            <rect x="86" y="88" width="68" height="44" rx="8" fill={secondaryColor} opacity="0.7" />
            <rect x="108" y="72" width="24" height="6" rx="2" fill={accentColor} />
          </g>
        );
      case 'cap':
        return (
          <g>
            <path d="M68 104 C68 58, 172 58, 172 104 Z" fill={primaryColor} stroke="#242824" strokeOpacity="0.16" strokeWidth="1.5" />
            <path d="M62 104 Q126 96 196 116 Q130 124 66 110 Z" fill={secondaryColor} stroke="#242824" strokeOpacity="0.15" />
            <circle cx="120" cy="60" r="3.5" fill={accentColor} />
            <path d="M120 62 L120 102" stroke="#242824" strokeOpacity="0.15" strokeWidth="1.2" />
          </g>
        );
      case 'sunglasses':
        return (
          <g>
            <rect x="44" y="72" width="64" height="44" rx="14" fill={primaryColor} />
            <rect x="52" y="79" width="48" height="30" rx="9" fill={secondaryColor} />
            <rect x="132" y="72" width="64" height="44" rx="14" fill={primaryColor} />
            <rect x="140" y="79" width="48" height="30" rx="9" fill={secondaryColor} />
            <path d="M108 84 Q120 76 132 84" fill="none" stroke={primaryColor} strokeWidth="6" />
            <circle cx="54" cy="80" r="2.2" fill={accentColor} />
            <circle cx="186" cy="80" r="2.2" fill={accentColor} />
          </g>
        );
      case 'belt':
        return (
          <g>
            <ellipse cx="120" cy="92" rx="64" ry="38" fill="none" stroke={primaryColor} strokeWidth="16" />
            <ellipse cx="120" cy="92" rx="64" ry="38" fill="none" stroke={secondaryColor} strokeWidth="2" strokeDasharray="5 4" />
            <rect x="166" y="78" width="22" height="28" rx="4" fill="none" stroke={accentColor} strokeWidth="5" />
            <line x1="166" y1="92" x2="180" y2="92" stroke={accentColor} strokeWidth="3.5" />
          </g>
        );
    }
  };

  return (
    <svg
      viewBox={viewBox}
      className="w-full h-full select-none"
      role="img"
      aria-label="Garment preview"
    >
      <rect width="240" height="180" fill={bgColor} />
      <ellipse
        cx="120"
        cy="156"
        rx="66"
        ry="8"
        fill="#000000"
        opacity={bgColor === '#F1EFE7' || bgColor === 'var(--th-stone)' ? 0.08 : 0.22}
      />
      {renderShape()}
    </svg>
  );
}

export function ProductMedia({
  imageUrl,
  garmentArt,
  title,
  className = '',
  cropMode = 'full',
  loading = 'lazy',
}: ProductMediaProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [imgError, setImgError] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(() =>
    Boolean(imageUrl && loadedImageCache.has(imageUrl))
  );

  useLayoutEffect(() => {
    setImgError(false);
    if (!imageUrl) {
      setImgLoaded(false);
      return;
    }
    if (loadedImageCache.has(imageUrl)) {
      setImgLoaded(true);
      return;
    }
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      loadedImageCache.add(imageUrl);
      setImgLoaded(true);
      return;
    }
    setImgLoaded(false);
  }, [imageUrl]);

  if (imageUrl && !imgError) {
    const objectClass =
      cropMode === 'detail'
        ? 'object-cover scale-125 object-center'
        : cropMode === 'texture'
          ? 'object-cover scale-150 object-bottom'
          : 'object-cover';

    return (
      <div className={`relative w-full h-full overflow-hidden bg-brand-stone ${className}`}>
        {!imgLoaded && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-brand-stone"
          />
        )}
        <img
          ref={imgRef}
          src={imageUrl}
          alt={title}
          loading={loading}
          decoding={imgLoaded ? 'sync' : 'async'}
          referrerPolicy="no-referrer"
          onLoad={() => {
            loadedImageCache.add(imageUrl);
            setImgLoaded(true);
          }}
          onError={() => setImgError(true)}
          className={`w-full h-full transition-opacity duration-150 ${objectClass} ${
            imgLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>
    );
  }

  return (
    <div className={`relative w-full h-full overflow-hidden bg-brand-stone ${className}`}>
      <GarmentStudioSvg garmentArt={garmentArt} cropMode={cropMode} />
    </div>
  );
}
