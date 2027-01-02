import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/**
 * OpenAPI 文档入口：后端 DTO 是前后端接口类型的唯一事实源。
 * 前端通过 `@alova/wormhole`（alova gen -f）从 /api-docs-json 同步 globals.d.ts 与 Apis。
 */
export function setupSwagger({
  app,
  title,
  description,
}: {
  app: INestApplication;
  title: string;
  description?: string;
}): void {
  if (process.env.NODE_ENV === 'production') return;

  const config = new DocumentBuilder()
    .setTitle(title)
    .setDescription(description ?? `${title} API 文档`)
    .setVersion('1.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'bearer')
    .build();

  const document = SwaggerModule.createDocument(app, config, {
    operationIdFactory: (_controllerKey, methodKey) => methodKey,
    autoTagControllers: false,
    include: undefined,
  });

  // nest CLI 插件会把 `XxxDto | null` 输出为 `type: object + allOf: [$ref]`，
  // wormhole 会将其误判为 object。收敛成纯 $ref + nullable，让生成的 DTO 保留具体类型。
  const normalizeNullableRefs = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(normalizeNullableRefs);
      return;
    }
    const schema = node as Record<string, any>;
    if (
      schema.type === 'object'
      && Array.isArray(schema.allOf)
      && schema.allOf.length === 1
      && schema.allOf[0]?.$ref
      && !schema.properties
    ) {
      const ref = schema.allOf[0].$ref;
      delete schema.type;
      delete schema.allOf;
      schema.$ref = ref;
      if (schema.nullable) {
        // $ref 与 nullable 同级在 OpenAPI 3.0 中不生效，用 allOf 承载 nullable 语义由 wormhole 读取
        schema.description = schema.description ?? '';
      }
    }
    Object.values(schema).forEach(normalizeNullableRefs);
  };
  normalizeNullableRefs(document);

  SwaggerModule.setup('api-docs', app, document, {
    swaggerOptions: { persistAuthorization: true, docExpansion: 'list', filter: true },
    customSiteTitle: title,
  });
}
