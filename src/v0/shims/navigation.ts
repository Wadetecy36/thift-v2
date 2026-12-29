import { useRouter as useViteRouter } from '@/lib/router';

export function useRouter() {
  const { navigate } = useViteRouter();
  return {
    push: (href: string) => navigate(href),
    replace: (href: string) => navigate(href),
    back: () => window.history.back(),
    forward: () => window.history.forward(),
    refresh: () => window.location.reload(),
    prefetch: () => {},
  };
}

export function usePathname(): string {
  return useViteRouter().pathname;
}

export function useSearchParams(): URLSearchParams {
  return useViteRouter().query;
}

export function notFound(): never {
  throw new Error('Not found');
}

export function redirect(href: string): void {
  window.location.hash = href;
}
