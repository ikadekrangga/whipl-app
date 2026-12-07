import path from 'node:path';
import { builtinModules } from 'node:module';
import { fileURLToPath } from 'node:url';

import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import boundaries from 'eslint-plugin-boundaries';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// See DEVELOPMENT_GUIDELINES.md §3 and SYSTEM_ARCHITECTURE.md §4.3.
export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.next/**',
      '**/.turbo/**',
      '**/coverage/**',
      '**/next-env.d.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      // NestJS modules are empty classes carrying a decorator.
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
      // SECURITY_GUIDELINES.md §6: raw unsafe Prisma queries are forbidden.
      'no-restricted-properties': [
        'error',
        { property: '$queryRawUnsafe', message: 'Use $queryRaw tagged template instead.' },
        { property: '$executeRawUnsafe', message: 'Use $executeRaw tagged template instead.' },
      ],
    },
  },
  {
    // SYSTEM_ARCHITECTURE.md §4.3: packages/* must never import from apps/*.
    plugins: { boundaries },
    settings: {
      'boundaries/root-path': repoRoot,
      'boundaries/elements': [
        { type: 'app', pattern: 'apps/*', capture: ['name'] },
        { type: 'package', pattern: 'packages/*', capture: ['name'] },
      ],
      'import/resolver': {
        typescript: {
          alwaysTryTypes: true,
          noWarnOnMultipleProjects: true,
          project: path.join(repoRoot, '*/*/tsconfig.json'),
        },
        node: true,
      },
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'allow',
          policies: [
            {
              from: { element: { type: 'package' } },
              disallow: { to: { element: { type: 'app' } } },
              message: 'packages/* must not import from apps/* (SYSTEM_ARCHITECTURE.md §4.3)',
            },
          ],
        },
      ],
    },
  },
  {
    // visualizer-engine is pure TypeScript: no DOM, React or Node APIs.
    files: ['packages/visualizer-engine/**', '**/visualizer-engine/src/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: '^node:', message: 'visualizer-engine must not use Node APIs.' },
            { group: builtinModules, message: 'visualizer-engine must not use Node APIs.' },
            {
              group: ['react', 'react-dom', 'react/*'],
              message: 'visualizer-engine must not use React.',
            },
          ],
        },
      ],
    },
  },
  prettier,
);
