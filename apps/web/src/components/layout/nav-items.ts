/** Main navigation; keys are message keys under layout.nav. */
export const navItems = [
  { href: '/', key: 'home' },
  { href: '/series', key: 'series' },
  { href: '/about', key: 'about' },
] as const;

/** Footer links; keys are message keys under layout.footer. */
export const footerItems = [
  { href: '/about', key: 'about' },
  { href: '/privacy', key: 'privacy' },
  { href: '/terms', key: 'terms' },
] as const;
