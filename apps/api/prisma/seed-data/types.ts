import type { Difficulty } from '../../src/generated/prisma/client.js';

export interface SeedCategory {
  slug: string;
  name: string;
  description: string;
  orderIndex: number;
}

export interface SeedLesson {
  slug: string;
  title: string;
  summary: string;
  estimatedMinutes: number;
  /** Markdown with KaTeX ($...$, $$...$$). */
  contentMd: string;
  /** In order; validated against the engine registry when seeding. */
  visualizations?: SeedVisualization[];
}

export interface SeedVisualization {
  /** A registered visualizer type, e.g. "array.padding". */
  type: string;
  title: string;
  /** Fields overriding the plugin's defaultConfig. */
  config?: Record<string, unknown>;
}

export interface SeedSeries {
  slug: string;
  categorySlug: string;
  title: string;
  summary: string;
  descriptionMd: string;
  difficulty: Difficulty;
  /** Position within its category. */
  orderIndex: number;
  /** In order; a lesson's orderIndex is its position here. */
  lessons: SeedLesson[];
}

export interface SeedUser {
  email: string;
  displayName: string;
  role: 'learner' | 'author' | 'admin';
}
