import type messages from '../../messages/id.json';

// Type-checked message keys: a missing or misspelt key fails `tsc`.
declare module 'next-intl' {
  interface AppConfig {
    Locale: 'id';
    Messages: typeof messages;
  }
}
