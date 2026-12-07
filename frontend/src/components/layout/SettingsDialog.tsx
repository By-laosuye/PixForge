import { useEffect, useState } from 'react'
import { Check, Loader2, Save, Settings2, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useApp } from '@/store/useAppStore'

/** 设置弹窗：生图与提示词优化各自独立配置，保存在 backend/data/config.json。 */
export function SettingsDialog() {
  const { config, status, saveConfig } = useApp()
  const [baseUrl, setBaseUrl] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [modelName, setModelName] = useState('')
  const [textBaseUrl, setTextBaseUrl] = useState('')
  const [textApiKey, setTextApiKey] = useState('')
  const [textModelName, setTextModelName] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!config) return
    setBaseUrl(config.api.base_url)
    setApiKey(config.api.api_key)
    setModelName(config.model.name)
    setTextBaseUrl(config.text_api?.base_url ?? '')
    setTextApiKey(config.text_api?.api_key ?? '')
    setTextModelName(config.text_model?.name ?? '')
  }, [config])

  const handleSave = async () => {
    setSaving(true)
    setSaved(false)
    setError('')
    try {
      await saveConfig({
        api: { base_url: baseUrl.trim(), api_key: apiKey.trim() },
        model: { name: modelName.trim() },
        text_api: { base_url: textBaseUrl.trim(), api_key: textApiKey.trim() },
        text_model: { name: textModelName.trim() },
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog>
      <Tooltip>
        <TooltipTrigger asChild>
          <DialogTrigger asChild>
            <Button variant="ghost" size="icon" className="rounded-xl">
              <Settings2 className="h-[18px] w-[18px]" />
            </Button>
          </DialogTrigger>
        </TooltipTrigger>
        <TooltipContent>设置</TooltipContent>
      </Tooltip>
      <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
        <div className="space-y-5 p-2">
          <div>
            <h2 className="text-lg font-bold">设置</h2>
            <p className="mt-1 text-sm text-muted-foreground">配置保存在本地 JSON 文件，修改后立即生效</p>
          </div>

          {/* 图像生成 */}
          <div className="space-y-4 rounded-xl border border-border bg-muted/30 p-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold">图像生成</span>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">接口地址</label>
              <Input
                name="image-api-base-url"
                autoComplete="off"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="请输入接口地址"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">API Key</label>
              <Input
                name="image-api-key-value"
                type="text"
                className="secret-input"
                autoComplete="off"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="请输入 API Key"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">模型</label>
              <Input
                name="image-model-name"
                autoComplete="off"
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                placeholder="请输入模型名称"
              />
            </div>
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              兼容 OpenAI <code className="rounded bg-muted px-1 py-0.5">/v1/images/generations</code> 格式
            </p>
          </div>

          {/* 提示词优化：独立配置 */}
          <div className="space-y-4 rounded-xl border border-border bg-muted/30 p-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              <span className="text-xs font-semibold">提示词优化</span>
              <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">独立配置</span>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">接口地址</label>
              <Input
                name="text-api-base-url"
                autoComplete="off"
                value={textBaseUrl}
                onChange={(e) => setTextBaseUrl(e.target.value)}
                placeholder="请输入文本模型接口地址"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">API Key</label>
              <Input
                name="text-api-key-value"
                type="text"
                className="secret-input"
                autoComplete="off"
                value={textApiKey}
                onChange={(e) => setTextApiKey(e.target.value)}
                placeholder="请输入 API Key"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">文本模型</label>
              <Input
                name="text-model-name"
                autoComplete="off"
                value={textModelName}
                onChange={(e) => setTextModelName(e.target.value)}
                placeholder="请输入文本模型名称"
              />
            </div>
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              用于把简单描述改写成正向 / 反向提示词，兼容 OpenAI{' '}
              <code className="rounded bg-muted px-1 py-0.5">/v1/chat/completions</code> 格式。可与生图接口不同。
            </p>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-[11px] text-muted-foreground">
            <span>连接状态</span>
            <span className={status?.comfyui_online ? 'text-emerald-600 dark:text-emerald-400' : 'text-sky-600 dark:text-sky-400'}>
              {status?.message ?? '检测中…'}
            </span>
          </div>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex items-center justify-between gap-3">
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              文件位置：<code className="rounded bg-muted px-1 py-0.5">backend/data/config.json</code>
              <br />无需重启服务
            </p>
            <Button onClick={() => void handleSave()} disabled={saving} className="shrink-0">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : saved ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
              {saving ? '保存中' : saved ? '已保存' : '保存配置'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
