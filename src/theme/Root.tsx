import React, {useEffect, useRef} from 'react';
import {useLocation} from '@docusaurus/router';

/**
 * Privacy-first, cookie-free pageview tracker.
 * Respects Do-Not-Track and sends only the page path and external referrer domain.
 */
export default function Root({children}: {children: React.ReactNode}): React.ReactElement {
  const location = useLocation();
  const lastTrackedRef = useRef<string>('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (navigator.doNotTrack === '1') return;

    const pathname = location.pathname || '/';
    if (pathname.startsWith('/admin') || lastTrackedRef.current === pathname) {
      return;
    }
    lastTrackedRef.current = pathname;

    let referrer = '';
    try {
      if (document.referrer) {
        const refUrl = new URL(document.referrer);
        if (refUrl.origin !== window.location.origin) {
          referrer = refUrl.hostname;
        }
      }
    } catch {
      referrer = '';
    }

    const payload = JSON.stringify({
      path: pathname.slice(0, 240),
      event_type: 'page_view',
      referrer,
    });

    try {
      if (navigator.sendBeacon) {
        const blob = new Blob([payload], {type: 'application/json'});
        navigator.sendBeacon('/api/analytics/track', blob);
      } else {
        void fetch('/api/analytics/track', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: payload,
          keepalive: true,
        }).catch(() => {});
      }
    } catch {
      // Never block or error page rendering
    }
  }, [location.pathname]);

  return <>{children}</>;
}
