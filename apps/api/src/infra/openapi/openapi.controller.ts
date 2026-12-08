import { Controller, Get, Inject, Module, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { DiscoveryModule, DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { API_PREFIX } from '@whipl/shared';

import { Public } from '../../common/decorators/public.decorator.js';
import { API_DOC_KEY, type ApiDocOptions } from '../../common/openapi/api-doc.decorator.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.schema.js';
import { buildOpenApiDocument, type DocumentedRoute } from './openapi.js';

function joinPath(...parts: string[]): string {
  return `/${parts
    .flatMap((part) => part.split('/'))
    .filter(Boolean)
    .join('/')}`;
}

/**
 * `GET /api/v1/docs`: OpenAPI 3.1 JSON generated from the zod schemas in @ApiDoc.
 * Mounted only when NODE_ENV=development (API_SPECIFICATION.md, header).
 */
@Controller('docs')
class OpenApiController {
  private document: Record<string, unknown> | undefined;

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
    private readonly reflector: Reflector,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get()
  @Public()
  get(): Record<string, unknown> {
    this.document ??= buildOpenApiDocument(this.routes(), this.env.APP_ORIGIN);
    return this.document;
  }

  private routes(): DocumentedRoute[] {
    const routes: DocumentedRoute[] = [];
    for (const wrapper of this.discovery.getControllers()) {
      const { metatype } = wrapper;
      if (typeof metatype !== 'function') continue;
      const prototype = metatype.prototype as Record<string, unknown>;
      const base = this.reflector.get<string | string[] | undefined>(PATH_METADATA, metatype);
      for (const name of this.scanner.getAllMethodNames(prototype)) {
        const handler = prototype[name];
        if (typeof handler !== 'function') continue;
        const doc = this.reflector.get<ApiDocOptions | undefined>(API_DOC_KEY, handler);
        if (doc === undefined) continue;
        const path = this.reflector.get<string | string[] | undefined>(PATH_METADATA, handler);
        const method = this.reflector.get<RequestMethod | undefined>(METHOD_METADATA, handler);
        routes.push({
          method: RequestMethod[method ?? RequestMethod.GET],
          path: joinPath(API_PREFIX, [base ?? ''].flat()[0] ?? '', [path ?? ''].flat()[0] ?? ''),
          doc,
        });
      }
    }
    return routes;
  }
}

@Module({ imports: [DiscoveryModule], controllers: [OpenApiController] })
export class OpenApiModule {}
