import * as React from 'react';

const MOBILE_BREAKPOINT = 767;

export function useIsMobile(maxWidth = MOBILE_BREAKPOINT) {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(
    undefined,
  );

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${maxWidth}px)`);
    const onChange = () => {
      setIsMobile(window.innerWidth <= maxWidth);
    };
    mql.addEventListener('change', onChange);
    setIsMobile(window.innerWidth <= maxWidth);
    return () => mql.removeEventListener('change', onChange);
  }, [maxWidth]);

  return !!isMobile;
}
