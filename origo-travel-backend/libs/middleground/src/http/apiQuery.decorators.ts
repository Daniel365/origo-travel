import { applyDecorators } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';

/** Declare PageQueryDto's four optional query parameters in OpenAPI. */
export function ApiPageQueries(): MethodDecorator {
  return applyDecorators(
    ApiQuery({ name: 'page', required: false, type: Number }),
    ApiQuery({ name: 'page_size', required: false, type: Number }),
    ApiQuery({ name: 'keyword', required: false, type: String }),
    ApiQuery({ name: 'status', required: false, type: String }),
  );
}

/** Declare CirclePageQueryDto's five optional query parameters in OpenAPI. */
export function ApiCirclePageQueries(): MethodDecorator {
  return applyDecorators(
    ApiQuery({ name: 'page', required: false, type: Number }),
    ApiQuery({ name: 'page_size', required: false, type: Number }),
    ApiQuery({ name: 'type', required: false, type: String }),
    ApiQuery({ name: 'destination_code', required: false, type: String }),
    ApiQuery({ name: 'keyword', required: false, type: String }),
  );
}
