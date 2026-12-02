export const loadedImageCache = new Set<string>();

const preloadedStarted = new Set<string>();

export function preloadImages(urls: readonly string[]): void {
  if (typeof window === 'undefined') return;

  for (const url of urls) {
    if (!url || preloadedStarted.has(url)) continue;
    preloadedStarted.add(url);

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      loadedImageCache.add(url);
    };
    img.src = url;

    if (img.complete && img.naturalWidth > 0) {
      loadedImageCache.add(url);
    } else if (typeof img.decode === 'function') {
      img.decode().then(() => {
        loadedImageCache.add(url);
      }).catch(() => {});
    }
  }
}
