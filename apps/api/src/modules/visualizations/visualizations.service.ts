import { Injectable } from '@nestjs/common';
import type {
  AdminVisualization,
  VisualizationCreate,
  VisualizationUpdate,
  VisualizerType,
} from '@whipl/shared';
import { registry, type RegisteredPlugin } from '@whipl/visualizer-engine';

import { AppError } from '../../common/errors/app-error.js';
import type { Actor } from '../../common/http/audit-context.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { TransactionRunner, type Tx } from '../../infra/prisma/transaction.js';
import { AuditService } from '../audit/audit.service.js';
import { ContentInvalidation } from '../catalog/content-invalidation.service.js';
import { type VisualizationRow, VisualizationsRepository } from './visualizations.repository.js';

const toAdminVisualization = ({ lessonId: _, ...v }: VisualizationRow): AdminVisualization => v;

/** The plugin of a type, or 422 unknown_visualizer. */
function pluginOf(type: string): RegisteredPlugin {
  if (!registry.has(type)) {
    throw new AppError('unknown_visualizer', {
      detail: `Visualizer type "${type}" tidak dikenal.`,
      errors: [{ path: 'visualizerType', message: 'Visualizer type tidak dikenal' }],
    });
  }
  return registry.get(type);
}

/**
 * Validates a config with the plugin's configSchema (the generator is never run). 422 with
 * paths under `config.` so the CMS form can point at the field.
 */
export function validConfig(plugin: RegisteredPlugin, config: unknown): Prisma.InputJsonValue {
  const result = plugin.configSchema.safeParse(config);
  if (!result.success) {
    throw new AppError('validation_failed', {
      detail: 'Config tidak sesuai visualizer type.',
      errors: result.error.issues.map((issue) => ({
        path: ['config', ...issue.path].map(String).join('.'),
        message: issue.message,
      })),
    });
  }
  // Configs come from JSON and the schemas only describe JSON values.
  return result.data as Prisma.InputJsonValue;
}

/** Visualizations of lessons (API_SPECIFICATION.md §4.5). */
@Injectable()
export class VisualizationsService {
  /** The registry is fixed at build time, so the list is computed once. */
  private readonly types: VisualizerType[] = registry.list().map((plugin) => ({
    type: plugin.type,
    version: plugin.version,
    title: plugin.title,
    configJsonSchema: registry.toJsonSchema(plugin.type),
    defaultConfig: plugin.defaultConfig,
  }));

  constructor(
    private readonly visualizations: VisualizationsRepository,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
    private readonly invalidation: ContentInvalidation,
  ) {}

  listTypes(): VisualizerType[] {
    return this.types;
  }

  /** visualizerVersion comes from the plugin; orderIndex defaults to the end of the lesson. */
  async create(
    actor: Actor,
    lessonId: string,
    body: VisualizationCreate,
  ): Promise<AdminVisualization> {
    const plugin = pluginOf(body.visualizerType);
    const config = validConfig(plugin, body.config);
    const { created, seriesSlug } = await this.transactions.run(async (tx) => {
      const lesson = await this.visualizations.findLesson(lessonId, tx);
      if (lesson === null) throw new AppError('not_found');
      const row = await this.visualizations.create(
        {
          lessonId,
          visualizerType: plugin.type,
          visualizerVersion: plugin.version,
          title: body.title ?? null,
          config,
          orderIndex: body.orderIndex ?? (await this.visualizations.nextOrderIndex(lessonId, tx)),
        },
        tx,
      );
      await this.record(tx, actor, 'visualization.create', row);
      return { created: row, seriesSlug: lesson.series.slug };
    });
    await this.invalidation.seriesChanged([seriesSlug], [lessonId]);
    return toAdminVisualization(created);
  }

  /** A new config is validated again against the current plugin version. */
  async update(actor: Actor, id: string, body: VisualizationUpdate): Promise<AdminVisualization> {
    const { updated, seriesSlug } = await this.transactions.run(async (tx) => {
      const current = await this.visualizations.findById(id, tx);
      if (current === null) throw new AppError('not_found');
      const lesson = await this.lessonOf(current, tx);
      const plugin = body.config === undefined ? undefined : pluginOf(current.visualizerType);
      const row = await this.visualizations.update(
        id,
        {
          title: body.title,
          orderIndex: body.orderIndex,
          ...(plugin === undefined
            ? {}
            : { config: validConfig(plugin, body.config), visualizerVersion: plugin.version }),
        },
        tx,
      );
      await this.record(tx, actor, 'visualization.update', row, Object.keys(body));
      return { updated: row, seriesSlug: lesson.series.slug };
    });
    await this.invalidation.seriesChanged([seriesSlug], [updated.lessonId]);
    return toAdminVisualization(updated);
  }

  async delete(actor: Actor, id: string): Promise<void> {
    const { lessonId, seriesSlug } = await this.transactions.run(async (tx) => {
      const current = await this.visualizations.findById(id, tx);
      if (current === null) throw new AppError('not_found');
      const lesson = await this.lessonOf(current, tx);
      if (!(await this.visualizations.delete(id, tx))) throw new AppError('not_found');
      await this.record(tx, actor, 'visualization.delete', current);
      return { lessonId: current.lessonId, seriesSlug: lesson.series.slug };
    });
    await this.invalidation.seriesChanged([seriesSlug], [lessonId]);
  }

  private async lessonOf(v: VisualizationRow, tx: Tx) {
    const lesson = await this.visualizations.findLesson(v.lessonId, tx);
    if (lesson === null) throw new AppError('not_found');
    return lesson;
  }

  private record(
    tx: Tx,
    actor: Actor,
    action: string,
    v: VisualizationRow,
    fields?: string[],
  ): Promise<void> {
    return this.audit.record(tx, {
      ...actor,
      action,
      entityType: 'visualization',
      entityId: v.id,
      metadata: {
        lessonId: v.lessonId,
        visualizerType: v.visualizerType,
        ...(fields === undefined ? {} : { fields }),
      },
    });
  }
}
