import { describe, expect, it } from 'vitest';

import HomePage from './page';

describe('HomePage', () => {
  it('renders the product name as the main heading', () => {
    const page = HomePage();
    expect(page.type).toBe('main');
    expect(JSON.stringify(page.props)).toContain('Whipl');
  });
});
