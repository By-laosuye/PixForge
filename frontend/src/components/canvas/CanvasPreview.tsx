import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Expand,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { copyText, downloadImage } from '@/lib/api'
import { useApp } from '@/store/useAppStore'

/** 生成中的蒙版动效：呼吸光晕 + 悬浮图标 + 环形轨道点，不再显示数字进度。 */
function GeneratingOverlay() {
  const { progressMessage, currentTaskId, cancel } = useApp()
  const done = progressMessage === '生成完成'

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="loading-veil absolute inset-0 z-10 flex flex-col items-center justify-center"
    >
      {/* 中心动效 */}
      <div className="relative flex h-40 w-40 items-center justify-center">
        {/* 呼吸光晕 */}
        <motion.div
          className="absolute inset-2 rounded-full bg-brand-gradient opacity-25 blur-2xl"
          animate={{ scale: [1, 1.15, 1], opacity: [0.25, 0.4, 0.25] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        />
        {/* 脉冲环 */}
        <div className="absolute inset-4 animate-pulse-ring rounded-full border border-primary/40" />
        <div className="absolute inset-4 animate-pulse-ring rounded-full border border-primary/30 [animation-delay:0.6s]" />
        {/* 旋转轨道 */}
        <motion.div
          className="absolute inset-0 rounded-full border border-dashed border-primary/25"
          animate={{ rotate: 360 }}
          transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}
        >
          <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-cyan-400 shadow-[0_0_10px_2px_rgba(34,211,238,0.6)]" />
          <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-fuchsia-400 shadow-[0_0_10px_2px_rgba(232,121,249,0.6)]" />
        </motion.div>
        {/* 悬浮主图标 */}
        <motion.div
          className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-primary/25 bg-card/70 shadow-glow backdrop-blur"
          animate={{ y: [0, -8, 0] }}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
        >
          {done ? (
            <CheckCircle2 className="h-7 w-7 text-emerald-500 dark:text-emerald-400" />
          ) : (
            <Sparkles className="h-7 w-7 text-primary" />
          )}
        </motion.div>
      </div>

      {/* 文案 */}
      <motion.div
        key={progressMessage}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-6 flex items-center gap-2 text-sm font-semibold text-foreground"
      >
        {!done && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
        {done ? '生成完成' : '正在生成图片…'}
      </motion.div>
      <div className="mt-3 flex gap-1.5">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="h-1.5 w-1.5 rounded-full bg-primary"
            animate={{ opacity: [0.25, 1, 0.25], y: [0, -3, 0] }}
            transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.18 }}
          />
        ))}
      </div>
      {!done && (
        <Button variant="outline" size="sm" className="mt-6" onClick={() => void cancel()}>
          取消任务
        </Button>
      )}
      <span className="sr-only">{currentTaskId}</span>
    </motion.div>
  )
}

export function CanvasPreview() {
  const {
    selectedRecord,
    selectedId,
    history,
    setSelectedId,
    isGenerating,
    regenerate,
    removeRecord,
  } = useApp()
  const [copied, setCopied] = useState(false)

  const index = history.findIndex((r) => r.id === selectedId)
  const hasPrev = index >= 0 && index < history.length - 1
  const hasNext = index > 0

  const goPrev = () => {
    if (hasPrev) setSelectedId(history[index + 1].id)
  }
  const goNext = () => {
    if (hasNext) setSelectedId(history[index - 1].id)
  }

  const handleCopy = async () => {
    if (!selectedRecord) return
    const ok = await copyText(selectedRecord.prompt)
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    }
  }

  return (
    <section className="glass-card relative flex min-h-[420px] min-w-0 flex-1 flex-col overflow-hidden">
      {/* 顶部小工具栏 */}
      <div className="absolute left-3 right-3 top-3 z-20 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {selectedRecord && (
            <Badge variant="secondary" className="glass-float gap-1.5">
              <ImageIcon className="h-3 w-3" />
              {selectedRecord.width}×{selectedRecord.height}
            </Badge>
          )}
          {selectedRecord?.status === 'completed' && !isGenerating && (
            <Badge variant="success" className="glass-float">已完成</Badge>
          )}
        </div>
        {selectedRecord && !isGenerating && (
          <div className="glass-float flex items-center gap-0.5 rounded-xl p-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" onClick={goPrev} disabled={!hasPrev}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>上一张</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" onClick={goNext} disabled={!hasNext}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>下一张</TooltipContent>
            </Tooltip>
            <div className="mx-0.5 h-4 w-px bg-border" />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" onClick={() => downloadImage(selectedRecord)}>
                  <Download className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>下载图片</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" onClick={() => void handleCopy()}>
                  {copied ? <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> : <Copy className="h-4 w-4" />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{copied ? '已复制' : '复制提示词'}</TooltipContent>
            </Tooltip>
            <Dialog>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DialogTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg">
                      <Expand className="h-4 w-4" />
                    </Button>
                  </DialogTrigger>
                </TooltipTrigger>
                <TooltipContent>放大查看</TooltipContent>
              </Tooltip>
              <DialogContent className="max-w-[min(92vw,1100px)] bg-transparent p-0">
                {selectedRecord.image_url && (
                  <img
                    src={selectedRecord.image_url}
                    alt={selectedRecord.prompt}
                    className="max-h-[86vh] w-full rounded-2xl object-contain"
                  />
                )}
              </DialogContent>
            </Dialog>
            <div className="mx-0.5 h-4 w-px bg-border" />
            {/* 关闭：从画布移除，仅取消选中，不删除历史 */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" onClick={() => setSelectedId(null)}>
                  <X className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>关闭图片</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg hover:text-red-500" onClick={() => void removeRecord(selectedRecord.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>删除</TooltipContent>
            </Tooltip>
          </div>
        )}
      </div>

      {/* 画布主体 */}
      <div className="grid-bg relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-4 sm:p-8">
        <AnimatePresence mode="wait">
          {isGenerating ? (
            <GeneratingOverlay key="generating" />
          ) : selectedRecord?.image_url ? (
            <motion.div
              key={selectedRecord.id}
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 1.03 }}
              transition={{ duration: 0.4, ease: 'easeOut' }}
              className="relative flex max-h-full max-w-full items-center justify-center"
            >
              <img
                src={selectedRecord.image_url}
                alt={selectedRecord.prompt}
                className="max-h-[calc(100vh-260px)] max-w-full rounded-2xl object-contain shadow-2xl shadow-slate-900/25 ring-1 ring-[hsl(var(--img-ring))] dark:shadow-black/60"
              />
            </motion.div>
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center text-center"
            >
              <div className="relative mb-7">
                <div className="absolute -inset-10 rounded-full bg-brand-gradient opacity-20 blur-3xl" />
                <div className="relative flex h-20 w-20 items-center justify-center rounded-3xl border border-border bg-card/60 shadow-lg">
                  <Sparkles className="h-9 w-9 text-primary" strokeWidth={1.5} />
                </div>
              </div>
              <h3 className="text-xl font-bold tracking-tight">画布已就绪</h3>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
                在左侧输入提示词，点击「开始生成」，你的作品将在这里呈现
              </p>
              <div className="mt-7 flex items-center gap-2 text-[11px] text-muted-foreground">
                <span className="rounded-lg border border-border bg-card/60 px-2.5 py-1">文生图</span>
                <span className="rounded-lg border border-border bg-card/60 px-2.5 py-1">实时进度</span>
                <span className="rounded-lg border border-border bg-card/60 px-2.5 py-1">历史复现</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 底部信息条 */}
      <AnimatePresence>
        {selectedRecord && selectedRecord.image_url && !isGenerating && (
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-border bg-card/50 px-4 py-2.5 text-[11px] backdrop-blur-md"
          >
            <div className="flex min-w-0 max-w-full items-center gap-2">
              <span className="shrink-0 text-muted-foreground">提示词</span>
              <span className="truncate font-medium text-foreground/90" title={selectedRecord.prompt}>
                {selectedRecord.prompt}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <span>种子</span>
              <span className="font-mono font-semibold text-primary">{selectedRecord.seed}</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <span>步数</span>
              <span className="font-mono font-semibold text-foreground/80">{selectedRecord.steps}</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <span>CFG</span>
              <span className="font-mono font-semibold text-foreground/80">{selectedRecord.cfg}</span>
            </div>
            <div className="ml-auto">
              <Button
                variant="link"
                size="sm"
                className="h-6 px-0 text-[11px]"
                onClick={() => void regenerate(selectedRecord.id)}
              >
                用相同参数重新生成
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
