import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

interface RouterContextValue {
  pathname: string;
  search: string;
  query: URLSearchParams;
  navigate: (to: string) => void;
  canGoBack: boolean;
  previousPath: string | null;
  goBack: (fallback?: string) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

function parseHash(): { pathname: string; search: string } {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [pathPart, searchPart = ''] = raw.split('?');
  const normalizedPath = pathPart.startsWith('/') ? pathPart : `/${pathPart}`;
  return {
    pathname: normalizedPath || '/',
    search: searchPart ? `?${searchPart}` : '',
  };
}

export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useState<{ pathname: string; search: string }>(() => parseHash());
  const [historyStack, setHistoryStack] = useState<string[]>(() => {
    const initial = parseHash();
    return [`${initial.pathname}${initial.search}`];
  });

  useEffect(() => {
    const onHashChange = () => {
      const next = parseHash();
      const nextFull = `${next.pathname}${next.search}`;
      setLocation(next);
      setHistoryStack((prev) => {
        if (prev.length >= 2 && prev[prev.length - 2] === nextFull) {
          return prev.slice(0, -1);
        }
        if (prev[prev.length - 1] === nextFull) {
          return prev;
        }
        return [...prev.slice(-29), nextFull];
      });
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((to: string) => {
    const target = to.startsWith('/') ? to : `/${to}`;
    if (window.location.hash === `#${target}`) {
      setLocation(parseHash());
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    window.location.hash = target;
  }, []);

  const previousPath = historyStack.length > 1 ? historyStack[historyStack.length - 2] ?? null : null;
  const canGoBack = Boolean(previousPath);

  const goBack = useCallback(
    (fallback = '/') => {
      if (previousPath) {
        window.history.back();
        return;
      }
      navigate(fallback);
    },
    [previousPath, navigate]
  );

  const query = useMemo(() => new URLSearchParams(location.search), [location.search]);

  const value = useMemo(
    () => ({
      pathname: location.pathname,
      search: location.search,
      query,
      navigate,
      canGoBack,
      previousPath,
      goBack,
    }),
    [location.pathname, location.search, query, navigate, canGoBack, previousPath, goBack]
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error('useRouter must be used inside RouterProvider');
  }
  return ctx;
}

export function Link({
  to,
  className = '',
  children,
  onClick,
  ariaLabel,
  ariaCurrent,
}: {
  to: string;
  className?: string;
  children: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  ariaLabel?: string;
  ariaCurrent?: React.AriaAttributes['aria-current'];
}) {
  const { navigate } = useRouter();
  const href = `#${to.startsWith('/') ? to : `/${to}`}`;

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (onClick) onClick(e);
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to);
  };

  return (
    <a
      href={href}
      onClick={handleClick}
      className={className}
      aria-label={ariaLabel}
      aria-current={ariaCurrent}
    >
      {children}
    </a>
  );
}
