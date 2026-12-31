import { ErrorCodeValue, ErrorHttpStatus } from './errorCodes';

export interface ApiResult<T = unknown> {
  success: boolean;
  code?: string;
  data?: T;
  statusCode?: number;
}

export class InterfaceResult {
  static ok<T>({ data }: { data?: T } = {}): ApiResult<T> {
    return { success: true, data, statusCode: 200 };
  }

  static fail<T = unknown>({
    code,
    data,
    statusCode,
  }: {
    code: ErrorCodeValue;
    data?: T;
    statusCode?: number;
  }): ApiResult<T> {
    const result: ApiResult<T> = {
      success: false,
      code,
      statusCode: statusCode || ErrorHttpStatus[code],
    };
    if (data !== undefined) {
      result.data = data;
    }
    return result;
  }
}
