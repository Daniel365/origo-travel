/** 行程生成真实阶段（见 docs/ai-generation-realtime.md §3） */
export type GenStage =
  'parsing' | 'kb_match' | 'ai_generating' | 'assembling' | 'validating' | 'saving' | 'done';

/** SSE `progress` 事件与 Socket.IO `ai:generate:progress` 共用的负载 */
export interface GenProgress {
  taskId?: string;
  stage: GenStage;
  progress: number;
  aiAssist?: boolean;
  destination?: { code: string; name: string };
  message?: string;
}

export type GenProgressHandler = (event: GenProgress) => void;

/** 服务内部结果：对外同步接口仍只返回 trip，流式接口额外需要 aiAssist */
export interface InternalGenerateResult {
  trip: import('./trip.view').TripView;
  aiAssist: boolean;
}
