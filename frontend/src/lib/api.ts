/** 后端 API 封装。开发环境由 Vite 代理到 http://127.0.0.1:8000。 */
import type {
  AppConfig,
  GenerationParams,
  GenerationRecord,
  ModelListResponse,
  PromptOptimizeResult,
  StatusResponse,
} from '@/types'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  })
  if (!resp.ok) {
    let detail = resp.statusText
    try {
      const data = await resp.json()
      detail = data.detail ?? detail
    } catch {
      /* ignore */
    }
    throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail))
  }
  return resp.json() as Promise<T>
}

export const api = {
  getStatus: () => request<StatusResponse>('/api/status'),
  getConfig: () => request<AppConfig>('/api/config'),
  saveConfig: (patch: Partial<AppConfig>) =>
    request<AppConfig>('/api/config', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  getModels: () => request<ModelListResponse>('/api/models'),
  generate: (params: GenerationParams) =>
    request<GenerationRecord>('/api/generate', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  optimizePrompt: (payload: { prompt: string; negative_prompt: string }) =>
    request<PromptOptimizeResult>('/api/prompt/optimize', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  cancel: (taskId: string) =>
    request<{ success: boolean }>(`/api/generate/${taskId}/cancel`, { method: 'POST' }),
  listHistory: () => request<GenerationRecord[]>('/api/history'),
  deleteRecord: (id: string) =>
    request<{ success: boolean }>(`/api/history/${id}`, { method: 'DELETE' }),
  regenerate: (id: string) =>
    request<GenerationRecord>(`/api/history/${id}/regenerate`, { method: 'POST' }),
}

/** 复制文本到剪贴板，带旧浏览器降级 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const el = document.createElement('textarea')
    el.value = text
    el.style.position = 'fixed'
    el.style.opacity = '0'
    document.body.appendChild(el)
    el.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(el)
    return ok
  }
}

/** 触发图片下载 */
export function downloadImage(record: GenerationRecord) {
  if (!record.image_url) return
  const link = document.createElement('a')
  link.href = record.image_url
  link.download = `pixforge_${record.id.slice(0, 8)}_${record.seed}.png`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}
