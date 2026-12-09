// Writes dist/tokens.css from the built tokens (run after tsc).
import { writeFileSync } from 'node:fs';

import { toCss } from '../dist/index.js';

writeFileSync(new URL('../dist/tokens.css', import.meta.url), toCss());
