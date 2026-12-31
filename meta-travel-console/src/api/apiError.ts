export interface ApiErrorInit {
  code: string;
  statusCode: number;
  data?: unknown;
  message?: string;
}

export class ApiError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly data: unknown;

  constructor({ code, statusCode, data, message }: ApiErrorInit) {
    super(message || code);
    this.name = "ApiError";
    this.code = code;
    this.statusCode = statusCode;
    this.data = data;
    Object.setPrototypeOf(this, ApiError.prototype);
  }

  get unauthorized(): boolean {
    return this.statusCode === 401;
  }

  static from({ error }: { error: unknown }): ApiError {
    if (error instanceof ApiError) {
      return error;
    }
    return new ApiError({ code: "NETWORK_ERROR", statusCode: 0 });
  }
}
