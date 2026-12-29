import type { ImgHTMLAttributes } from 'react';
import { cn } from '@/v0/lib/utils';

type NextImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  src: string;
  alt: string;
  fill?: boolean;
  unoptimized?: boolean;
  priority?: boolean;
  sizes?: string;
  quality?: number;
};

/**
 * Vite-compatible shim for next/image. Renders a plain responsive <img> and
 * supports Next's `fill` layout mode without the Next image optimizer.
 */
export default function Image({
  src,
  alt,
  fill,
  unoptimized: _unoptimized,
  priority,
  sizes,
  quality: _quality,
  className,
  loading,
  ...rest
}: NextImageProps) {
  return (
    <img
      src={src}
      alt={alt}
      sizes={sizes}
      loading={priority ? 'eager' : loading ?? 'lazy'}
      decoding="async"
      className={cn(fill && 'absolute inset-0 h-full w-full', className)}
      {...rest}
    />
  );
}
