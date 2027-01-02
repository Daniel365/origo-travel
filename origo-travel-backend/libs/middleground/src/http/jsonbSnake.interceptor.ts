import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { camelToSnakeDeep } from '@travel/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

/** Entity JSONB columns whose internal keys stay camelCase in DB/Agent contract but must be snake_case on HTTP wire. */
const JSONB_SUBTREE_KEYS = new Set([
  'days',
  'budget',
  'parsed',
  'kb',
  'hotels',
  'packing',
  'countdown',
  'budget_base',
  'plan_snapshot',
  'source_meta',
  'provenance',
  'extra', 'payload', 'review_selections', 'apply_result', 'auto_audit',
]);

function convertJsonbSubtrees(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(convertJsonbSubtrees);
  if (typeof value === 'object' && value !== null && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = JSONB_SUBTREE_KEYS.has(k) ? camelToSnakeDeep(v) : convertJsonbSubtrees(v);
    }
    return out;
  }
  return value;
}

@Injectable()
export class JsonbSnakeInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(map((data) => convertJsonbSubtrees(data)));
  }
}
