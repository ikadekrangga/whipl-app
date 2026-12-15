import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

import { loadAllPlugins } from '../lib/visualizer-plugins';

// Components look plugins up synchronously once loaded; the app loads groups on demand.
await loadAllPlugins();

afterEach(() => {
  cleanup();
});

// jsdom lacks the pointer and resize APIs Radix primitives call.
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
// Node-environment specs (`@vitest-environment node`) have no DOM to patch.
if (typeof Element !== 'undefined') {
  globalThis.ResizeObserver ??= ResizeObserverStub;
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => undefined;
  Element.prototype.scrollIntoView ??= () => undefined;
}
