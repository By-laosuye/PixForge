/** 全局应用状态：参数、历史、生成进度、模型与连接状态。 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { api } from '@/lib/api'
import { useWebSocket } from '@/hooks/useWebSocket'
import {
  DEFAULT_PARAMS,
  type AppConfig,
  type GenerationParams,
  type GenerationRecord,
  type ModelListResponse,
  type ProgressEvent,
  type StatusResponse,
} from '@/types'

type Theme = 'dark' | 'light'

interface AppContextValue {
  params: GenerationParams
  setParams: (patch: Partial<GenerationParams>) => void
  resetParams: () => void

  history: GenerationRecord[]
  selectedId: string | null
  setSelectedId: (id: string | null) => void
  selectedRecord: GenerationRecord | null

  isGenerating: boolean
  optimizing: boolean
  progress: number
  progressMessage: string
  currentTaskId: string | null

  status: StatusResponse | null
  config: AppConfig | null
  models: ModelListResponse
  wsConnected: boolean
  error: string | null
  setError: (msg: string | null) => void

  theme: Theme
  toggleTheme: () => void

  generate: () => Promise<void>
  optimizePrompt: () => Promise<void>
  cancel: () => Promise<void>
  regenerate: (id: string) => Promise<void>
  removeRecord: (id: string) => Promise<void>
  saveConfig: (patch: Partial<AppConfig>) => Promise<void>
  refresh: () => Promise<void>
}

const AppContext = createContext<AppContextValue | null>(null)

const EMPTY_MODELS: ModelListResponse = {
  checkpoints: [],
  loras: [],
  samplers: [],
  schedulers: [],
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [params, setParamsState] = useState<GenerationParams>(DEFAULT_PARAMS)
  const [history, setHistory] = useState<GenerationRecord[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    // 记住画布选中的图片；关闭（null）后刷新也不再自动打开历史图
    try {
      const saved = localStorage.getItem('pixforge-selected-id')
      return saved && saved !== 'null' ? saved : null
    } catch {
      return null
    }
  })
  const [isGenerating, setIsGenerating] = useState(false)
  const [optimizing, setOptimizing] = useState(false)
  const [progress, setProgress] = useState(0)
  const [progressMessage, setProgressMessage] = useState('')
  const [currentTaskId, setCurrentTaskId] = useState<string | null>(null)
  const [status, setStatus] = useState<StatusResponse | null>(null)
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [models, setModels] = useState<ModelListResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [theme, setTheme] = useState<Theme>(() => {
    // 默认白天模式；记住用户上次的选择
    try {
      return localStorage.getItem('pixforge-theme') === 'dark' ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })

  // 主题切换：同步到 document 并持久化
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    try {
      localStorage.setItem('pixforge-theme', theme)
    } catch {
      /* 忽略隐私模式下的存储失败 */
    }
  }, [theme])

  // 画布选中状态持久化：关闭后再刷新不会被历史图重新选中
  useEffect(() => {
    try {
      localStorage.setItem('pixforge-selected-id', selectedId ?? 'null')
    } catch {
      /* 忽略隐私模式下的存储失败 */
    }
  }, [selectedId])

  // 初始拉取历史、状态、模型
  const refresh = useCallback(async () => {
    try {
      const [hist, stat, mdl, cfg] = await Promise.all([
        api.listHistory(),
        api.getStatus(),
        api.getModels(),
        api.getConfig(),
      ])
      setHistory(hist)
      setStatus(stat)
      setModels(mdl)
      setConfig(cfg)
      setParamsState((prev) => ({ ...prev, model: cfg.model.name }))
      // 选中状态由 localStorage 恢复，不再默认打开历史第一张；若 id 已失效则清空
      setSelectedId((prev) => (prev && hist.some((r) => r.id === prev) ? prev : null))
    } catch (e) {
      setError(e instanceof Error ? e.message : '连接后端失败')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  // WebSocket 事件处理
  const handleEvent = useCallback((event: ProgressEvent) => {
    const { type, task_id, status: evtStatus, progress: evtProgress, record } = event
    if (task_id === currentTaskId || type === 'queued' || type === 'completed') {
      // 记录当前任务
      if (type === 'queued' || type === 'started') {
        setCurrentTaskId(task_id)
        setIsGenerating(true)
        setProgress(evtProgress)
        setProgressMessage(type === 'queued' ? '排队中…' : '准备采样…')
      } else if (type === 'progress') {
        setProgress(evtProgress)
        setProgressMessage(event.message ?? '采样中…')
      } else if (type === 'completed') {
        setIsGenerating(false)
        setProgress(100)
        setProgressMessage('生成完成')
        setSelectedId(task_id)
      } else if (type === 'failed') {
        setIsGenerating(false)
        setProgressMessage(event.message ?? '生成失败')
        setError(event.message ?? '生成失败')
      }
    }

    if (record) {
      setHistory((prev) => {
        // 同一 id 可能存在重复（HTTP 响应与 WS queued 事件各加一次），全部同步更新
        const exists = prev.some((r) => r.id === record.id)
        if (!exists) return [record, ...prev]
        return prev.map((r) => (r.id === record.id ? record : r))
      })
    } else if (type === 'queued' || type === 'started' || type === 'progress') {
      // 后端在这些事件中未附带完整 record，标记本地记录状态即可
      setHistory((prev) =>
        prev.map((r) =>
          r.id === task_id ? { ...r, status: evtStatus, progress: evtProgress } : r,
        ),
      )
    }
  }, [currentTaskId])

  const { connected: wsConnected } = useWebSocket(handleEvent)

  const setParams = useCallback((patch: Partial<GenerationParams>) => {
    setParamsState((prev) => ({ ...prev, ...patch }))
  }, [])

  const resetParams = useCallback(() => setParamsState(DEFAULT_PARAMS), [])

  const generate = useCallback(async () => {
    setError(null)
    if (!params.prompt.trim()) {
      setError('请先输入提示词')
      return
    }
    try {
      const record = await api.generate(params)
      setHistory((prev) => {
        // 去重：WebSocket 的 queued 事件可能已插入同一 id
        if (prev.some((r) => r.id === record.id)) return prev
        return [record, ...prev]
      })
      setCurrentTaskId(record.id)
      setSelectedId(record.id)
      setIsGenerating(true)
      setProgress(0)
      setProgressMessage('排队中…')
    } catch (e) {
      setError(e instanceof Error ? e.message : '提交生成失败')
    }
  }, [params])

  const optimizePrompt = useCallback(async () => {
    setError(null)
    if (!params.prompt.trim()) {
      setError('请先输入提示词')
      return
    }
    if (!config?.text_api?.base_url || !config?.text_model?.name) {
      setError('请先在设置 → 提示词优化中配置接口地址、API Key 和文本模型')
      return
    }
    setOptimizing(true)
    try {
      const result = await api.optimizePrompt({
        prompt: params.prompt,
        negative_prompt: params.negative_prompt,
      })
      setParamsState((prev) => ({
        ...prev,
        prompt: result.positive_prompt || prev.prompt,
        negative_prompt: result.negative_prompt || prev.negative_prompt,
      }))
    } catch (e) {
      setError(e instanceof Error ? e.message : '优化提示词失败')
    } finally {
      setOptimizing(false)
    }
  }, [params, config])

  const cancel = useCallback(async () => {
    if (!currentTaskId) return
    try {
      await api.cancel(currentTaskId)
      setIsGenerating(false)
      setProgressMessage('已取消')
      setHistory((prev) =>
        prev.map((r) =>
          r.id === currentTaskId ? { ...r, status: 'failed', error: '已取消' } : r,
        ),
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : '取消失败')
    }
  }, [currentTaskId])

  const regenerate = useCallback(async (id: string) => {
    setError(null)
    try {
      const record = await api.regenerate(id)
      setHistory((prev) => {
        // 去重：WebSocket 的 queued 事件可能已插入同一 id
        if (prev.some((r) => r.id === record.id)) return prev
        return [record, ...prev]
      })
      setCurrentTaskId(record.id)
      setSelectedId(record.id)
      setIsGenerating(true)
      setProgress(0)
      setProgressMessage('排队中…')
    } catch (e) {
      setError(e instanceof Error ? e.message : '重新生成失败')
    }
  }, [])

  const removeRecord = useCallback(async (id: string) => {
    try {
      await api.deleteRecord(id)
      setHistory((prev) => prev.filter((r) => r.id !== id))
      setSelectedId((prev) => (prev === id ? null : prev))
    } catch (e) {
      setError(e instanceof Error ? e.message : '删除失败')
    }
  }, [])

  const saveConfig = useCallback(async (patch: Partial<AppConfig>) => {
    setError(null)
    try {
      const updated = await api.saveConfig(patch)
      setConfig(updated)
      setParamsState((prev) => ({ ...prev, model: updated.model.name }))
      const [stat, mdl] = await Promise.all([api.getStatus(), api.getModels()])
      setStatus(stat)
      setModels(mdl)
    } catch (e) {
      const message = e instanceof Error ? e.message : '保存配置失败'
      setError(message)
      throw e
    }
  }, [])

  const selectedRecord = useMemo(
    () => history.find((r) => r.id === selectedId) ?? null,
    [history, selectedId],
  )

  const value: AppContextValue = {
    params,
    setParams,
    resetParams,
    history,
    selectedId,
    setSelectedId,
    selectedRecord,
    isGenerating,
    optimizing,
    progress,
    progressMessage,
    currentTaskId,
    status,
    config,
    models: models ?? EMPTY_MODELS,
    wsConnected,
    error,
    setError,
    theme,
    toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
    generate,
    optimizePrompt,
    cancel,
    regenerate,
    removeRecord,
    saveConfig,
    refresh,
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp 必须在 AppProvider 内使用')
  return ctx
}
