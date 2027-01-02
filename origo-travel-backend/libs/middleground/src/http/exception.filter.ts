import {
  CodedError,
  ErrorCode,
  ErrorHttpStatus,
  ErrorCodeValue,
  InterfaceResult,
} from '@travel/core';
import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { FastifyReply } from 'fastify';
import { ValidationFailedException } from './validationExceptionFactory';

const STATUS_CODES: Record<number, ErrorCodeValue> = {
  400: ErrorCode.COMMON_VALIDATION_FAILED,
  401: ErrorCode.COMMON_UNAUTHORIZED,
  403: ErrorCode.COMMON_FORBIDDEN,
  404: ErrorCode.COMMON_NOT_FOUND,
  429: ErrorCode.COMMON_RATE_LIMITED,
};

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    const body = this.toBody({ exception });
    void reply.status(body.status_code || 200).send(body);
  }

  toBody({ exception }: { exception: unknown }) {
    if (exception instanceof CodedError) {
      return InterfaceResult.fail({
        code: exception.code,
        data: exception.data,
        statusCode: exception.statusCode,
      });
    }
    if (exception instanceof ValidationFailedException) {
      return InterfaceResult.fail({
        code: ErrorCode.COMMON_VALIDATION_FAILED,
        data: { errors: exception.errors },
      });
    }
    if (exception instanceof BadRequestException) {
      return InterfaceResult.fail({
        code: ErrorCode.COMMON_VALIDATION_FAILED,
        data: { errors: [] },
      });
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      let code: ErrorCodeValue = STATUS_CODES[status];
      if (!code) {
        code = ErrorCode.COMMON_INTERNAL_ERROR;
      }
      return InterfaceResult.fail({ code, statusCode: status });
    }
    this.logger.error(exception);
    return InterfaceResult.fail({
      code: ErrorCode.COMMON_INTERNAL_ERROR,
      statusCode: ErrorHttpStatus.COMMON_INTERNAL_ERROR,
    });
  }
}
