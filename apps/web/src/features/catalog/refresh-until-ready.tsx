'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

const INTERVAL_MS = 1500;
const ATTEMPTS = 10;

/**
 * Sits on the placeholder of a site built without an API (getCatalog): asks for the page again
 * until the server has rebuilt it, which removes this component.
 */
export function RefreshUntilReady() {
  const router = useRouter();
  useEffect(() => {
    let left = ATTEMPTS;
    const timer = setInterval(() => {
      router.refresh();
      left -= 1;
      if (left === 0) clearInterval(timer);
    }, INTERVAL_MS);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
