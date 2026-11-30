import { useEffect, useState } from 'react';

export interface UseMediaQueryOptions {
  getInitialValueInEffect?: boolean;
}

type MediaQueryCallback = (event: { matches: boolean; media: string }) => void;

function getQueryList(query: string) {
  if (typeof window === 'undefined' || !('matchMedia' in window)) {
    return null;
  }
  return window.matchMedia(query);
}

function getInitialValue(query: string, initialValue?: boolean) {
  if (typeof initialValue === 'boolean') {
    return initialValue;
  }
  return getQueryList(query)?.matches ?? false;
}

function attachMediaListener(
  queryList: MediaQueryList,
  callback: MediaQueryCallback,
) {
  try {
    const listener = (event: MediaQueryListEvent) => callback(event);
    queryList.addEventListener('change', listener);
    return () => queryList.removeEventListener('change', listener);
  } catch {
    const legacyQueryList = queryList as MediaQueryList & {
      addListener: (callback: MediaQueryCallback) => void;
      removeListener: (callback: MediaQueryCallback) => void;
    };

    legacyQueryList.addListener(callback);
    return () => legacyQueryList.removeListener(callback);
  }
}

/**
 * Whether a media query matches, kept current as the viewport changes.
 *
 * The value is read synchronously on first render so layout decisions do not
 * flash the wrong shell before the effect subscribes to viewport changes.
 */
export function useMediaQuery(
  query: string,
  initialValue?: boolean,
  { getInitialValueInEffect = false }: UseMediaQueryOptions = {},
): boolean {
  const [matches, setMatches] = useState(() =>
    getInitialValueInEffect ? (initialValue ?? false) : getInitialValue(query),
  );

  useEffect(() => {
    const list = getQueryList(query);

    if (!list) {
      return undefined;
    }

    const onChange = (event: { matches: boolean }) => {
      setMatches(event.matches);
    };

    setMatches(list.matches);
    return attachMediaListener(list, onChange);
  }, [query]);

  return matches;
}

const compactShellQuery = '(max-width: 1023px)';
const compactShellMaxWidth = 1023;

function getVisualViewportWidth() {
  if (typeof window === 'undefined') {
    return null;
  }

  return window.visualViewport?.width ?? window.innerWidth;
}

function getScreenWidth() {
  if (typeof window === 'undefined') {
    return null;
  }

  return window.screen?.width ?? null;
}

export function isCompactShellViewport(
  mediaMatches: boolean,
  viewportWidth: number | null,
  screenWidth: number | null,
) {
  return (
    mediaMatches ||
    (viewportWidth !== null && viewportWidth <= compactShellMaxWidth) ||
    (screenWidth !== null && screenWidth <= compactShellMaxWidth)
  );
}

function getCompactShellValue() {
  return isCompactShellViewport(
    getQueryList(compactShellQuery)?.matches ?? false,
    getVisualViewportWidth(),
    getScreenWidth(),
  );
}

/**
 * Below the tablet breakpoint the sidebar becomes an overlay drawer.
 *
 * Safari can briefly report desktop layout dimensions while an iPhone refresh
 * is settling. screen.width remains the device's stable CSS-pixel width, so
 * it prevents the desktop split pane mounting during that window. Watching
 * visualViewport and the media query still keeps ordinary resize/orientation
 * changes in step with the rendered viewport.
 */
export function useIsCompactShell() {
  const [isCompact, setIsCompact] = useState(getCompactShellValue);

  useEffect(() => {
    const list = getQueryList(compactShellQuery);
    const visualViewport = window.visualViewport;
    const update = () => setIsCompact(getCompactShellValue());
    const detachMediaListener = list
      ? attachMediaListener(list, update)
      : undefined;

    update();
    visualViewport?.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);

    return () => {
      detachMediaListener?.();
      visualViewport?.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return isCompact;
}

/** Below the phone breakpoint forms stack and overlays go full-screen. */
export const useIsPhone = () => useMediaQuery('(max-width: 639px)');
