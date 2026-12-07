import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Box,
  ChevronDown,
  Dices,
  Loader2,
  RotateCcw,
  Settings2,
  Sparkles,
  WandSparkles,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useApp } from '@/store/useAppStore'
import { SHAPE_PRESETS } from '@/types'
import { cn } from '@/lib/utils'

function FieldLabel({ children, value }: { children: ReactNode; value?: string }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <span className="text-xs font-medium text-muted-foreground">{children}</span>
      {value && <span className="font-mono text-xs font-semibold text-primary">{value}</span>}
    </div>
  )
}

export function ControlPanel() {
  const {
    params,
    setParams,
    resetParams,
    isGenerating,
    error,
    setError,
    generate,
    config,
    optimizing,
    optimizePrompt,
  } = useApp()

  const [advancedOpen, setAdvancedOpen] = useState(false)

  // Ctrl / ⌘ + Enter 快速生成
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        void generate()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [generate])

  return (
    <aside className="glass-card flex h-full min-h-0 w-full flex-col overflow-hidden lg:w-[336px] lg:shrink-0">
      {/* 头部 */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-gradient shadow-glow">
            <WandSparkles className="h-4 w-4 text-white" />
          </div>
          <h2 className="text-sm font-bold tracking-tight">创作面板</h2>
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" className="h-7 w-7 rounded-lg" onClick={resetParams}>
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>重置参数</TooltipContent>
        </Tooltip>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
        {/* 正向提示词 */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">提示词</span>
            <button
              onClick={() => void optimizePrompt()}
              disabled={optimizing || isGenerating || !params.prompt.trim()}
              title={
                config?.text_api?.base_url && config?.text_model?.name
                  ? '让文本模型改写提示词'
                  : '请先在设置里配置文本模型'
              }
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-primary transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {optimizing ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <WandSparkles className="h-3 w-3" />
              )}
              {optimizing ? '优化中' : '优化提示词'}
            </button>
          </div>
          <div className="relative">
            <Textarea
              value={params.prompt}
              onChange={(e) => setParams({ prompt: e.target.value })}
              placeholder="描述你想要创造的画面…&#10;例如：赛博朋克风格的城市夜景，霓虹灯光，雨天倒影，电影级画质"
              className="min-h-[112px] resize-none pr-8 leading-relaxed"
              maxLength={2000}
            />
            {params.prompt && (
              <button
                onClick={() => setParams({ prompt: '' })}
                className="absolute right-2 top-2 rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label="清空提示词"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="mt-1.5 text-right text-[10px] text-muted-foreground">
            {params.prompt.length} / 2000
          </div>
        </div>

        {/* 负面提示词 */}
        <div>
          <FieldLabel>负面提示词</FieldLabel>
          <Textarea
            value={params.negative_prompt}
            onChange={(e) => setParams({ negative_prompt: e.target.value })}
            placeholder="不想出现的内容…"
            className="min-h-[60px] resize-none text-xs leading-relaxed"
          />
        </div>

        <Separator />

        {/* 当前模型（只配置一个） */}
        <div>
          <FieldLabel>当前模型</FieldLabel>
          <div className="flex items-center gap-2 rounded-xl border border-border bg-background/50 px-3 py-2.5">
            <Box className="h-4 w-4 shrink-0 text-primary" />
            <span
              className={cn(
                'min-w-0 flex-1 truncate font-mono text-xs',
                !params.model && 'text-muted-foreground',
              )}
              title={params.model}
            >
              {params.model || '尚未设置模型'}
            </span>
          </div>
          <p className="mt-1.5 text-[10px] leading-relaxed text-muted-foreground">
            只需一个模型，在顶部「设置」中修改
          </p>
        </div>

        {/* 高级参数（默认折叠） */}
        <div className="overflow-hidden rounded-xl border border-border/70">
          <button
            onClick={() => setAdvancedOpen((v) => !v)}
            className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-semibold transition-colors hover:bg-accent/50"
          >
            <span className="flex items-center gap-2">
              <Settings2 className="h-3.5 w-3.5 text-primary" />
              高级参数
            </span>
            <motion.div animate={{ rotate: advancedOpen ? 180 : 0 }} transition={{ duration: 0.2 }}>
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            </motion.div>
          </button>
          <AnimatePresence initial={false}>
            {advancedOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: 'easeInOut' }}
                className="overflow-hidden"
              >
                <div className="space-y-4 border-t border-border/70 px-3 py-4">
                  {/* 图片形状 */}
                  <div>
                    <FieldLabel>图片形状</FieldLabel>
                    <div className="grid grid-cols-3 gap-2">
                      {SHAPE_PRESETS.map((preset) => {
                        const active = params.width === preset.width && params.height === preset.height
                        return (
                          <button
                            key={preset.label}
                            onClick={() => setParams({ width: preset.width, height: preset.height })}
                            className={cn(
                              'flex flex-col items-center justify-center gap-1.5 rounded-xl border px-1 py-3 text-[11px] font-medium transition-all',
                              active
                                ? 'border-primary/60 bg-primary/10 text-primary shadow-sm'
                                : 'border-border text-muted-foreground hover:border-primary/40 hover:text-foreground',
                            )}
                          >
                            <span
                              className={cn(
                                'block rounded-[3px] border-2 border-current',
                                preset.shape === 'square' && 'h-5 w-5',
                                preset.shape === 'portrait' && 'h-6 w-4',
                                preset.shape === 'landscape' && 'h-4 w-6',
                              )}
                            />
                            {preset.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* 种子 */}
                  <div>
                    <FieldLabel>随机种子</FieldLabel>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        value={params.seed}
                        onChange={(e) => setParams({ seed: Number(e.target.value) })}
                        className="h-9 flex-1 font-mono text-xs"
                      />
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="secondary"
                            size="icon"
                            className="h-9 w-9 shrink-0"
                            onClick={() => setParams({ seed: Math.floor(Math.random() * 2**31) })}
                          >
                            <Dices className="h-4 w-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>随机种子</TooltipContent>
                      </Tooltip>
                    </div>
                    <p className="mt-1.5 text-[10px] text-muted-foreground">-1 表示每次随机生成</p>
                  </div>

                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* 底部操作区 */}
      <div className="border-t border-border bg-card/40 p-4">
        {error && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-3 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300"
          >
            <span className="flex-1">{error}</span>
            <button onClick={() => setError(null)} aria-label="关闭提示">
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}

        <motion.div whileHover={{ scale: isGenerating ? 1 : 1.015 }} whileTap={{ scale: 0.985 }}>
          <Button
            variant={isGenerating ? 'outline' : 'gradient'}
            className="h-12 w-full text-sm font-bold"
            onClick={() => void generate()}
            disabled={isGenerating}
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> 生成图片中…
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" /> 开始生成
              </>
            )}
          </Button>
        </motion.div>

        <p className="mt-2.5 text-center text-[10px] text-muted-foreground">
          {isGenerating ? '可在画布中取消任务' : 'Ctrl / ⌘ + Enter 快速生成'}
        </p>
      </div>
    </aside>
  )
}
