import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { ApiResult, InterfaceResult } from '@travel/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

/** Wraps every successful response in the { success, data, statusCode } envelope. */
@Injectable()
export class ResultInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<ApiResult> {
    return next.handle().pipe(map((data: unknown) => InterfaceResult.ok({ data: data ?? null })));
  }
}
