import { toast } from "sonner";
import { ApiError } from "./apiError";

export interface InterfaceResult<T = unknown> {
  success: boolean;
  data?: T;
  statusCode: number;
  message?: string;
  code?: string;
}

export interface ApiCallOptions<T = unknown> {
  api: (data?: unknown) => Promise<T>;
  successMessage?: string;
  errorMessage?: string;
  showErrorToast?: boolean;
  showLoading?: boolean | ((loading: boolean) => void);
  onSuccess?: (result: InterfaceResult<T>) => void;
  onError?: (error: unknown) => void;
}

function resolveMessage(error: unknown): { message: string; code?: string; statusCode: number } {
  if (error instanceof ApiError) {
    return { message: error.message, code: error.code, statusCode: error.statusCode };
  }
  if (error instanceof Error) {
    return { message: error.message, statusCode: 0 };
  }
  return { message: "请求失败", statusCode: 0 };
}

/**
 * 管理端业务请求唯一收口：永不 throw，成功和业务失败都返回 InterfaceResult。
 * 页面只判 result.success / 读 result.data，不自己弹错、不手写 loading 开关。
 */
export async function handleApiResults<T = unknown>({
  api,
  successMessage,
  errorMessage,
  showErrorToast = true,
  showLoading,
  onSuccess,
  onError,
}: ApiCallOptions<T>): Promise<InterfaceResult<T>> {
  if (typeof showLoading === "function") showLoading(true);
  try {
    const data = await api();
    const result: InterfaceResult<T> = { success: true, data, statusCode: 200 };
    if (successMessage) toast.success(successMessage);
    onSuccess?.(result);
    return result;
  } catch (error) {
    const { message, code, statusCode } = resolveMessage(error);
    const result: InterfaceResult<T> = {
      success: false,
      statusCode,
      message: errorMessage ?? message,
      code,
    };
    if (showErrorToast && statusCode !== 401) {
      toast.error(result.message ?? "请求失败");
    }
    onError?.(error);
    return result;
  } finally {
    if (typeof showLoading === "function") showLoading(false);
  }
}
