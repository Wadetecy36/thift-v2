import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from 'react';
import { useRouter } from '@/lib/router';

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  href: string;
  children?: ReactNode;
  prefetch?: boolean;
  replace?: boolean;
  scroll?: boolean;
};

/**
 * Vite-compatible shim for next/link. Maps Next.js hrefs onto the existing
 * hash router while preserving query strings and hash fragments.
 */
export default function Link({
  href,
  children,
  onClick,
  prefetch: _prefetch,
  replace: _replace,
  scroll: _scroll,
  ...rest
}: LinkProps) {
  const { navigate } = useRouter();

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    if (rest.target && rest.target !== '_self') return;
    if (!href || href.startsWith('http') || href.startsWith('mailto:') || href.startsWith('tel:')) {
      return;
    }
    event.preventDefault();
    const [pathAndQuery, fragment = ''] = href.split('#');
    const withFragment = fragment ? `${pathAndQuery}#${fragment}` : pathAndQuery;
    navigate(withFragment);
    if (!fragment) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else {
      window.setTimeout(() => {
        document.getElementById(fragment)?.scrollIntoView({ behavior: 'smooth' });
      }, 80);
    }
  };

  return (
    <a href={`#${href}`} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}
