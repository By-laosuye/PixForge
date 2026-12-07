/** 与后端 Pydantic 模型一一对应的前端类型。 */

export interface GenerationParams {
  prompt: string
  negative_prompt: string
  model: string
  lora: string | null
  lora_weight: number
  width: number
  height: number
  steps: number
  cfg: number
  seed: number
  sampler: string
  scheduler: string
}

export type GenerationStatus = 'queued' | 'running' | 'completed' | 'failed'

export interface GenerationRecord extends GenerationParams {
  id: string
  status: GenerationStatus
  progress: number
  node_id: string | null
  image_path: string | null
  image_url: string | null
  error: string | null
  created_at: string
  finished_at: string | null
}

export interface ModelInfo {
  name: string
  type: 'checkpoint' | 'lora'
  size_mb: number | null
}

export interface ModelListResponse {
  checkpoints: ModelInfo[]
  loras: ModelInfo[]
  samplers: string[]
  schedulers: string[]
}

export interface StatusResponse {
  comfyui_online: boolean
  mode: 'mock' | 'comfyui' | 'api'
  queue_size: number
  gpu: string | null
  message: string
}

/** 本地 JSON 配置（backend/data/config.json） */
export interface AppConfig {
  api: {
    base_url: string
    api_key: string
  }
  model: {
    name: string
  }
  /** 提示词优化：与生图完全独立的一套配置 */
  text_api: {
    base_url: string
    api_key: string
  }
  text_model: {
    name: string
  }
  comfyui?: {
    host: string
    port: number
    mock_mode?: boolean
  }
}

/** 提示词优化结果 */
export interface PromptOptimizeResult {
  positive_prompt: string
  negative_prompt: string
}

export type ProgressEventType =
  | 'queued'
  | 'started'
  | 'progress'
  | 'completed'
  | 'failed'
  | 'history_update'

export interface ProgressEvent {
  type: ProgressEventType
  task_id: string
  status: GenerationStatus
  progress: number
  message?: string
  record?: GenerationRecord
}

/** 默认生成参数 */
export const DEFAULT_PARAMS: GenerationParams = {
  prompt: '',
  negative_prompt: 'low quality, worst quality, blurry, watermark, text, deformed',
  model: '',
  lora: null,
  lora_weight: 0.8,
  width: 1024,
  height: 1024,
  steps: 20,
  cfg: 7,
  seed: -1,
  sampler: 'euler',
  scheduler: 'normal',
}

/** 图片形状：三种直观选择，映射到 GPT Image 支持的标准尺寸 */
export const SHAPE_PRESETS = [
  { label: '正方形', width: 1024, height: 1024, shape: 'square' },
  { label: '竖图', width: 1024, height: 1536, shape: 'portrait' },
  { label: '横图', width: 1536, height: 1024, shape: 'landscape' },
] as const
