import { createAlova } from "alova";
import fetchAdapter from "alova/fetch";
import { ApiError } from "./apiError";
import { authEvents } from "./authEvents";
import { createApis, mountApis, withConfigType } from "./createApis";

interface RawEnvelope {
  success?: unknown;
  code?: unknown;
  data?: unknown;
  status_code?: unknown;
  message?: unknown;
}

class EnvelopeReader {
  static async read({ response }: { response: Response }): Promise<RawEnvelope> {
    try {
      const body: unknown = await response.json();
      if (body && typeof body === "object") {
        return body;
      }
      return {};
    } catch {
      return {};
    }
  }

  static fail({ response, body }: { response: Response; body: RawEnvelope }): ApiError {
    let code = "UNKNOWN";
    if (typeof body.code === "string") {
      code = body.code;
    }
    let statusCode = response.status;
    if (typeof body.status_code === "number") {
      statusCode = body.status_code;
    }
    const message = typeof body.message === 'string' && body.message ? body.message : undefined;
    return new ApiError({ code, statusCode, data: body.data, message });
  }
}

// 请求走 Next rewrites 代理到 console API，cookie 同域下发。管理端数据要实时，关闭 GET 缓存。
export const alovaInstance = createAlova({
  baseURL: "/api/v1",
  requestAdapter: fetchAdapter(),
  cacheFor: null,
  beforeRequest: (method) => {
    method.config.credentials = "same-origin";
  },
  responded: {
    onSuccess: async (response, method) => {
      const body = await EnvelopeReader.read({ response });
      if (!response.ok || body.success !== true) {
        const error = EnvelopeReader.fail({ response, body });
        if (
          error.unauthorized &&
          !method.url.endsWith("/auth/login") &&
          !method.url.endsWith("/auth/email-login") &&
          !method.url.endsWith("/auth/password/change")
        ) {
          authEvents.emitUnauthorized();
        }
        throw error;
      }
      return body.data;
    },
    onError: (error: unknown) => {
      throw ApiError.from({ error });
    },
  },
});

/** 全局接口配置（由 alova gen 生成的 globals.d.ts 引用） */
export const $$userConfigMap = withConfigType({});

const Apis = createApis(alovaInstance, $$userConfigMap);

mountApis(Apis);

export default Apis;
export { Apis };
