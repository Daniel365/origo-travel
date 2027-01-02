import type { Prefs, Trip } from '@/api/types'
import { Apis } from '@/api'
import { getDeviceFingerprint, getOrCreateDeviceId } from '@/utils/deviceFingerprint'

/** 生成阶段：与后端 docs/ai-generation-realtime.md §3 对齐，未知阶段原样透传 */
export type GenerateStage
  = | 'parsing'
    | 'kb_match'
    | 'ai_generating'
    | 'assembling'
    | 'validating'
    | 'saving'
    | 'done'
    | (string & {})

/** 与现有 GenerateDto 一致；taskId 由 streamGenerate 单独合并进流式请求体 */
export interface GeneratePayload {
  query: string
  start_date?: string
  prefs: Prefs
}

export interface GenerateProgressEvent {
  task_id?: string
  stage: GenerateStage
  progress: number
  ai_assist?: boolean
  destination?: { code: string, name: string }
  message?: string
}

export interface StreamGenerateOptions {
  payload: GeneratePayload
  token: string
  task_id?: string
  onProgress?: (progress: GenerateProgressEvent) => void
  signal?: AbortSignal
}

export interface StreamGenerateResult {
  trip: Trip
  ai_assist: boolean
  task_id: string
}

/** 服务端持久化的生成任务快照（GET /trips/generate/status/:taskId） */
export interface GenerateTaskState {
  task_id: string
  status: 'running' | 'done' | 'error' | 'not_found'
  stage?: GenerateProgressEvent['stage']
  progress?: number
  ai_assist?: boolean
  destination?: { code: string, name: string }
  trip_id?: string
  code?: string
  message?: string
  updated_at?: number
}

/** 流式生成错误：带后端错误码，message 为空时由调用方按错误码本地化兜底 */
export class GenerateStreamError extends Error {
  readonly code: string
  readonly statusCode?: number

  constructor(code: string, message = '', statusCode?: number) {
    super(message)
    this.name = 'GenerateStreamError'
    this.code = code
    this.statusCode = statusCode
  }
}

/** 主动取消：页面据此静默处理，不弹错误提示 */
export function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false
  }
  return (error as { name?: string }).name === 'AbortError' || (error as { code?: string }).code === 'ABORT_ERR'
}

function createAbortError(): Error {
  const error = new Error('The operation was aborted.')
  error.name = 'AbortError'
  return error
}

interface StreamErrorBody {
  code?: string
  message?: string | string[]
  statusCode?: number
  data?: { code?: string, message?: string } | null
}

/** HTTP 非 2xx（流未建立）时兼容业务信封与 Nest/Fastify 错误体 */
function parseErrorBody(text: string): { code: string, message: string } {
  try {
    const body = JSON.parse(text) as StreamErrorBody
    const rawMessage = body?.message ?? body?.data?.message ?? ''
    const message = Array.isArray(rawMessage) ? rawMessage.join('；') : rawMessage
    const code = body?.code || body?.data?.code || 'UNKNOWN'
    return { code, message }
  }
  catch {
    return { code: 'UNKNOWN', message: '' }
  }
}

interface SseEvent {
  event: string
  data: string
}

/** 解析单个 SSE 事件块：event 字段 + 多行 data 拼接，忽略注释/心跳行 */
function parseSseBlock(block: string): SseEvent | null {
  let event = ''
  const dataLines: string[] = []
  for (const line of block.split('\n')) {
    if (!line || line.startsWith(':')) {
      continue
    }
    const colon = line.indexOf(':')
    const field = colon === -1 ? line : line.slice(0, colon)
    let value = colon === -1 ? '' : line.slice(colon + 1)
    if (value.startsWith(' ')) {
      value = value.slice(1)
    }
    if (field === 'event') {
      event = value
    }
    else if (field === 'data') {
      dataLines.push(value)
    }
  }
  if (!dataLines.length) {
    return null
  }
  return { event: event || 'message', data: dataLines.join('\n') }
}

function parseJson<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T
  }
  catch {
    return null
  }
}

/** H5：POST /trips/generate/stream，按 SSE 契约读取进度并返回最终行程 */
async function streamGenerateH5({
  payload,
  token,
  task_id,
  onProgress,
  signal,
}: StreamGenerateOptions): Promise<StreamGenerateResult> {
  const baseURL = import.meta.env.VITE_H5_API_BASE_URL || '/api/v1'
  let response: Response
  try {
    response = await fetch(`${baseURL}/trips/generate/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream',
        'Authorization': `Bearer ${token}`,
        'X-Device-Fingerprint': getDeviceFingerprint(),
        'X-Device-Id': getOrCreateDeviceId(),
      },
      body: JSON.stringify({ ...payload, task_id }),
      signal,
    })
  }
  catch (error) {
    if (signal?.aborted) {
      throw isAbortError(error) ? error : createAbortError()
    }
    if (isAbortError(error)) {
      throw error
    }
    throw new GenerateStreamError('NETWORK_ERROR')
  }

  const contentType = response.headers.get('content-type') || ''
  if (!response.ok || !contentType.includes('text/event-stream')) {
    let text = ''
    try {
      text = await response.text()
    }
    catch {
      text = ''
    }
    const { code, message } = parseErrorBody(text)
    throw new GenerateStreamError(code, message, response.status)
  }

  if (!response.body) {
    throw new GenerateStreamError('UNKNOWN')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  let result: StreamGenerateResult | null = null
  let streamDone = false

  const handleBlock = (block: string): StreamGenerateResult | null => {
    const parsed = parseSseBlock(block)
    if (!parsed) {
      return null
    }
    if (parsed.event === 'progress') {
      const data = parseJson<GenerateProgressEvent>(parsed.data)
      if (data && typeof data === 'object') {
        onProgress?.(data)
      }
      return null
    }
    if (parsed.event === 'result') {
      const data = parseJson<{ trip?: Trip, ai_assist?: boolean, task_id?: string }>(parsed.data)
      if (!data?.trip) {
        throw new GenerateStreamError('UNKNOWN')
      }
      return {
        trip: data.trip,
        ai_assist: Boolean(data.ai_assist),
        task_id: data.task_id || task_id || '',
      }
    }
    if (parsed.event === 'error') {
      const data = parseJson<{ code?: string, message?: string }>(parsed.data)
      throw new GenerateStreamError(data?.code || 'UNKNOWN', data?.message || '')
    }
    return null
  }

  try {
    while (!result && !streamDone) {
      const { value, done } = await reader.read()
      if (signal?.aborted) {
        throw createAbortError()
      }
      if (value) {
        buffer += decoder.decode(value, { stream: true })
      }
      buffer = buffer.replace(/\r\n/g, '\n')
      let boundary = buffer.indexOf('\n\n')
      while (boundary !== -1) {
        const block = buffer.slice(0, boundary)
        buffer = buffer.slice(boundary + 2)
        result = handleBlock(block)
        if (result) {
          break
        }
        boundary = buffer.indexOf('\n\n')
      }
      if (result) {
        break
      }
      if (done) {
        // 流关闭时刷新解码器并处理末尾没有空行分隔的残余事件
        buffer += decoder.decode()
        buffer = buffer.replace(/\r\n/g, '\n')
        const rest = buffer.trim()
        if (rest) {
          result = handleBlock(rest)
        }
        streamDone = true
      }
    }
  }
  catch (error) {
    if (signal?.aborted) {
      throw isAbortError(error) ? error : createAbortError()
    }
    if (isAbortError(error)) {
      throw error
    }
    if (error instanceof GenerateStreamError) {
      throw error
    }
    throw new GenerateStreamError('NETWORK_ERROR')
  }
  finally {
    try {
      await reader.cancel()
    }
    catch {
      // 流已结束或连接已断开，忽略取消时的异常
    }
  }

  if (result) {
    return result
  }
  // 流意外结束且没有 result/error 事件
  throw new GenerateStreamError('UNKNOWN')
}

/** 非 H5 回退：沿用同步接口与请求层错误提示，保守上报阶段 */
async function streamGenerateFallback({
  payload,
  task_id,
  onProgress,
}: StreamGenerateOptions): Promise<StreamGenerateResult> {
  const id = task_id || ''
  onProgress?.({ task_id: id, stage: 'parsing', progress: 8 })
  onProgress?.({ task_id: id, stage: 'assembling', progress: 50, ai_assist: false })
  const trip = await Apis.trips.generate({
    data: payload,
    timeout: 120000,
  })
  onProgress?.({ task_id: id, stage: 'validating', progress: 80, ai_assist: false })
  onProgress?.({ task_id: id, stage: 'done', progress: 100, ai_assist: false })
  return { trip, ai_assist: false, task_id: id }
}

export function streamGenerate(options: StreamGenerateOptions): Promise<StreamGenerateResult> {
  // #ifdef H5
  return streamGenerateH5(options)
  // #endif
  // #ifndef H5
  return streamGenerateFallback(options)
  // #endif
}

/**
 * 按 taskId 回查服务端任务状态（SSE 断线恢复 / Socket 重连同步）。
 * 事件只是通知：网络失败或流被代理切断时，生成仍在服务端继续，客户端据此补齐进度或结果。
 */
export async function fetchGenerateState({
  token,
  task_id,
}: {
  token: string
  task_id: string
}): Promise<GenerateTaskState | null> {
  if (!token || !task_id) {
    return null
  }
  const baseURL = import.meta.env.VITE_H5_API_BASE_URL || '/api/v1'
  try {
    const response = await fetch(`${baseURL}/trips/generate/status/${encodeURIComponent(task_id)}`, {
      method: 'GET',
      headers: { 'Authorization': `Bearer ${token}`, 'X-Device-Fingerprint': getDeviceFingerprint(), 'X-Device-Id': getOrCreateDeviceId() },
    })
    if (!response.ok) {
      return null
    }
    const data = await response.json() as GenerateTaskState
    if (!data || typeof data !== 'object' || typeof data.status !== 'string') {
      return null
    }
    return data
  }
  catch {
    return null
  }
}
