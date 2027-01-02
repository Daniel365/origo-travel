/**
 * Socket.IO v4 最小 WebSocket 客户端（零依赖，基于 uni.connectSocket）。
 *
 * 协议要点（Engine.IO v4 over websocket，见 docs/circle-notifications.md §7）：
 * - 收到 `0{...}`（open）→ 发送 `40{"token":"<jwt>"}` 完成命名空间鉴权
 * - 收到 `40` / `40{...}`（connect ack）→ 标记已连接，重连计数归零，并广播本地
 *   `connection:established` 事件，供页面在认证成功后刷新数据
 * - 收到 `2`（ping）→ 回 `3`（pong）
 * - 收到 `42["event", payload]` → 分发给模块级订阅表里的 handler
 * - 收到 `41`（服务端断开）/ `44`（鉴权拒绝，如 token 失效）→ 停止自动重连，等待
 *   connectSocket() 显式重试（App onShow / 重新登录），避免用坏 token 无限重连
 * - onClose / onError / 握手超时 → 指数退避重连
 *
 * 订阅表由模块维护，页面卸载只移除自己的 handler，不销毁连接；重连成功后
 * 再次发送 `40{"token"}` 即恢复鉴权与服务端推送，不依赖页面重新挂载。
 */
import type { NotificationItemResponseDto } from '@/api/globals'

type SocketHandler<T = unknown> = (payload: T) => void

/** 服务端推送事件负载（§7） */
export interface ConnectionEstablishedPayload {
  uid?: string
  timestamp: number
}

export interface NotificationPushPayload {
  data: NotificationItemResponseDto & { unread_count?: number }
  eventType?: string
  timestamp?: number
}

export interface UnreadPushPayload {
  count: number
  timestamp?: number
}

export interface SocketEventMap {
  'connection:established': ConnectionEstablishedPayload
  'notification': NotificationPushPayload
  'notification:unread': UnreadPushPayload
}

const RECONNECT_BASE_MS = 1000
const RECONNECT_MAX_MS = 30000
const CONNECT_TIMEOUT_MS = 10000

/** 模块级订阅表：event → handlers（同一事件可有多个 handler） */
const subscribers = new Map<string, Set<SocketHandler<never>>>()

let socketTask: UniApp.SocketTask | null = null
/** 连接代次：每次新建/销毁任务自增，用于忽略已废弃任务的迟到回调 */
let generation = 0
let connected = false
let activeToken = ''
let reconnectTimer: ReturnType<typeof setTimeout> | null = null
let reconnectAttempt = 0
let connectTimer: ReturnType<typeof setTimeout> | null = null

function clearReconnectTimer(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
}

function clearConnectTimer(): void {
  if (connectTimer) {
    clearTimeout(connectTimer)
    connectTimer = null
  }
}

/** 读取当前登录 token；store 未就绪时回落到 persist 写入的 storage */
function getToken(): string {
  try {
    const store = useUserStore()
    if (store && typeof store.token === 'string') {
      return store.token
    }
  }
  catch {
    // pinia 尚未激活时回落读取持久化数据
  }
  try {
    const saved = uni.getStorageSync('user') as unknown
    if (saved && typeof saved === 'object' && typeof (saved as { token?: unknown }).token === 'string') {
      return (saved as { token: string }).token
    }
  }
  catch {
    // ignore
  }
  return ''
}

/** 组装 Socket.IO 端点：VITE_WS_BASE_URL 优先；H5 同源；其余平台取 VITE_API_BASE_URL 的 origin */
function buildSocketUrl(): string {
  const explicit = ((import.meta.env.VITE_WS_BASE_URL as string | undefined) || '').trim()
  let base = ''
  if (explicit) {
    base = explicit.replace(/\/+$/, '')
  }
  else if (typeof window !== 'undefined' && window.location && window.location.host) {
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
    base = `${protocol}://${window.location.host}`
  }
  else {
    const apiBase = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').trim()
    base = apiBase
      .replace(/\/+$/, '')
      .replace(/\/api\/v1$/i, '')
      .replace(/^https:/i, 'wss:')
      .replace(/^http:/i, 'ws:')
  }
  base = base.replace(/\/socket\.io\/?$/i, '')
  if (!/^wss?:\/\//i.test(base)) {
    return ''
  }
  return `${base}/socket.io/?EIO=4&transport=websocket`
}

function sendPacket(data: string): void {
  const task = socketTask
  if (!task) {
    return
  }
  try {
    task.send({
      data,
      fail: () => {
        // 发送失败交由 onClose / onError / 连接看门狗触发重连
      },
    })
  }
  catch {
    // ignore
  }
}

function dispatch(event: string, payload: unknown): void {
  const handlers = subscribers.get(event)
  if (!handlers || handlers.size === 0) {
    return
  }
  for (const handler of Array.from(handlers)) {
    try {
      ;(handler as SocketHandler<unknown>)(payload)
    }
    catch (error) {
      console.error(`[socket] handler for "${event}" failed`, error)
    }
  }
}

/** 销毁当前任务并让代次自增，使其迟到的 onClose/onError 全部失效 */
function disposeTask(): void {
  generation += 1
  connected = false
  clearConnectTimer()
  const task = socketTask
  socketTask = null
  if (task) {
    try {
      task.close({ code: 1000, reason: 'client close' })
    }
    catch {
      // ignore
    }
  }
}

/** 指数退避重连：1s 起倍增至 30s 封顶；仅登录态才排程 */
function scheduleReconnect(): void {
  if (reconnectTimer) {
    return
  }
  if (!getToken()) {
    activeToken = ''
    return
  }
  const delay = Math.min(RECONNECT_BASE_MS * 2 ** reconnectAttempt, RECONNECT_MAX_MS)
  reconnectAttempt += 1
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null
    const token = getToken()
    if (!token) {
      activeToken = ''
      return
    }
    openSocket(token)
  }, delay)
}

function handleDisconnect(): void {
  disposeTask()
  scheduleReconnect()
}

/** 鉴权被拒或服务端主动断开：不自动重连，清掉活跃 token，由 connectSocket() 触发下一次尝试 */
function stopReconnect(): void {
  clearReconnectTimer()
  disposeTask()
  activeToken = ''
  reconnectAttempt = 0
}

function handleMessage(raw: unknown): void {
  if (typeof raw !== 'string' || raw.length === 0) {
    return
  }
  const type = raw.charAt(0)

  // Engine.IO open：先发 Socket.IO 命名空间鉴权包
  if (type === '0') {
    const token = getToken() || activeToken
    sendPacket(token ? `40${JSON.stringify({ token })}` : '40')
    return
  }
  // Engine.IO ping → pong
  if (type === '2') {
    sendPacket(`3${raw.slice(1)}`)
    return
  }
  // Engine.IO close
  if (type === '1') {
    handleDisconnect()
    return
  }
  // 其余 Engine.IO 包（3 pong / 6 noop 等）忽略
  if (type !== '4') {
    return
  }

  const subType = raw.charAt(1)
  // 40 / 40{...}：Socket.IO 命名空间连接成功
  if (subType === '0') {
    connected = true
    reconnectAttempt = 0
    clearConnectTimer()
    dispatch('connection:established', { timestamp: Date.now() } satisfies ConnectionEstablishedPayload)
    return
  }
  // 41：服务端断开；44：连接被拒绝（如 token 失效）→ 停止自动重连，避免坏 token 无限重试
  if (subType === '1' || subType === '4') {
    stopReconnect()
    return
  }
  // 42["event", payload]
  if (subType === '2') {
    let parsed: unknown
    try {
      parsed = JSON.parse(raw.slice(2))
    }
    catch {
      return
    }
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return
    }
    const [event, ...args] = parsed as [unknown, ...unknown[]]
    if (typeof event !== 'string') {
      return
    }
    dispatch(event, args.length > 1 ? args : args[0])
  }
}

function openSocket(token: string): void {
  const url = buildSocketUrl()
  if (!url) {
    return
  }
  const gen = ++generation
  activeToken = token
  connected = false

  let task: UniApp.SocketTask | null = null
  try {
    task = uni.connectSocket({
      url,
      fail: () => {
        if (gen !== generation) {
          return
        }
        handleDisconnect()
      },
      complete: () => {
        // 传 complete 以在所有端稳定拿到 SocketTask 返回值
      },
    })
  }
  catch {
    task = null
  }

  if (!task) {
    scheduleReconnect()
    return
  }

  socketTask = task

  task.onMessage((res) => {
    if (gen !== generation) {
      return
    }
    handleMessage(res.data)
  })

  const onFail = () => {
    if (gen !== generation) {
      return
    }
    handleDisconnect()
  }
  task.onClose(onFail)
  task.onError(onFail)

  // 看门狗：10s 内未完成鉴权握手视为连接失败
  clearConnectTimer()
  connectTimer = setTimeout(() => {
    connectTimer = null
    if (gen !== generation || connected) {
      return
    }
    handleDisconnect()
  }, CONNECT_TIMEOUT_MS)
}

/**
 * 建立连接（幂等）。
 * - 无 token 时不做任何事（并确保旧连接已断开）
 * - 同 token 且已有任务（连接中/已连接）时直接返回
 * - token 变化时用新 token 重建连接
 * - 处于退避等待期时立即重试（适用于 App onShow / 重新登录）
 */
export function connectSocket(): void {
  const token = getToken()
  if (!token) {
    disconnectSocket()
    return
  }
  if (socketTask && activeToken === token) {
    return
  }
  clearReconnectTimer()
  reconnectAttempt = 0
  disposeTask()
  openSocket(token)
}

/** 主动断开（登出 / 无登录态）；不会清除订阅表 */
export function disconnectSocket(): void {
  clearReconnectTimer()
  clearConnectTimer()
  reconnectAttempt = 0
  activeToken = ''
  disposeTask()
}

/** 当前是否已完成 Socket.IO 命名空间鉴权（收到 40 之后为 true） */
export function isSocketConnected(): boolean {
  return connected && socketTask !== null
}

/**
 * 订阅服务端推送事件；返回取消函数。
 * 订阅表是模块级的，重连后无需重新订阅；同一事件可注册多个 handler。
 */
export function onSocketEvent<K extends keyof SocketEventMap>(
  event: K,
  handler: SocketHandler<SocketEventMap[K]>,
): () => void
export function onSocketEvent<T = unknown>(event: string, handler: SocketHandler<T>): () => void
export function onSocketEvent(event: string, handler: SocketHandler<never>): () => void {
  let handlers = subscribers.get(event)
  if (!handlers) {
    handlers = new Set()
    subscribers.set(event, handlers)
  }
  const entry = handler as SocketHandler<never>
  handlers.add(entry)
  return () => {
    const current = subscribers.get(event)
    if (!current) {
      return
    }
    current.delete(entry)
    if (current.size === 0) {
      subscribers.delete(event)
    }
  }
}
