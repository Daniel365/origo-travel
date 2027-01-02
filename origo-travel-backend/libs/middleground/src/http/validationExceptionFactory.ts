import { BadRequestException, ValidationError, ValidationPipe } from '@nestjs/common';

export interface FieldError {
  field: string;
  rule: string;
}

export class ValidationFailedException extends BadRequestException {
  constructor(readonly errors: FieldError[]) {
    super('COMMON_VALIDATION_FAILED');
  }
}

export class ValidationErrors {
  static flatten({ errors, parent }: { errors: ValidationError[]; parent?: string }): FieldError[] {
    const result: FieldError[] = [];
    errors.forEach((error) => {
      let field = error.property;
      if (parent) {
        field = `${parent}.${error.property}`;
      }
      Object.keys(error.constraints || {}).forEach((rule) => result.push({ field, rule }));
      if (error.children && error.children.length > 0) {
        result.push(...ValidationErrors.flatten({ errors: error.children, parent: field }));
      }
    });
    return result;
  }

  static factory(errors: ValidationError[]): ValidationFailedException {
    return new ValidationFailedException(ValidationErrors.flatten({ errors }));
  }

  static pipe(): ValidationPipe {
    return new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidUnknownValues: false,
      exceptionFactory: (errors) => ValidationErrors.factory(errors),
    });
  }
}

export const validationExceptionFactory = (errors: ValidationError[]) =>
  ValidationErrors.factory(errors);
