import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Copy,
  Download,
  History,
  ImageOff,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { copyText, downloadImage } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useApp } from '@/store/useAppStore'
import type { GenerationRecord } from '@/types'

function ThumbnailActions({ record }: { record: GenerationRecord }) {
  const { removeRecord } = useApp()
  const [copied, setCopied] = useState(false)

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (await copyText(record.prompt)) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1200)
    }
  }

  const actionCls =
    'rounded-lg bg-white/15 p-2 text-white shadow-sm backdrop-blur transition-colors hover:bg-primary'

  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-slate-900/70 opacity-0 backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-100">
      <div className="flex items-center gap-1.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <button className={actionCls} onClick={(e) => { e.stopPropagation(); downloadImage(record) }} aria-label="下载">
              <Download className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent>下载</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button className={actionCls} onClick={(e) => void handleCopy(e)} aria-label="复制提示词">
              {copied ? <Sparkles className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </TooltipTrigger>
          <TooltipContent>{copied ? '已复制' : '复制提示词'}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button className="rounded-lg bg-white/15 p-2 text-white shadow-sm backdrop-blur transition-colors hover:bg-red-500" onClick={(e) => { e.stopPropagation(); void removeRecord(record.id) }} aria-label="删除">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent>删除</TooltipContent>
        </Tooltip>
      </div>
      <span className="max-w-full truncate px-2 text-[10px] text-white/85" title={record.prompt}>
        {record.prompt}
      </span>
    </div>
  )
}

export function HistoryGallery() {
  const { history, selectedId, setSelectedId, refresh } = useApp()
  const [refreshing, setRefreshing] = useState(false)

  const handleRefresh = async () => {
    setRefreshing(true)
    await refresh()
    setRefreshing(false)
  }

  return (
    <aside className="glass-card flex h-full min-h-0 w-full flex-col overflow-hidden xl:w-[300px] xl:shrink-0">
      {/* 头部 */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/12">
            <History className="h-4 w-4 text-primary" />
          </div>
          <h2 className="text-sm font-bold">历史画廊</h2>
          <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-[10px]">{history.length}</Badge>
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-lg"
              onClick={() => void handleRefresh()}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>刷新历史</TooltipContent>
        </Tooltip>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        {history.length === 0 ? (
          <div className="flex h-full min-h-[240px] flex-col items-center justify-center px-6 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-dashed border-border bg-card/40">
              <ImageOff className="h-6 w-6 text-muted-foreground/60" />
            </div>
            <p className="text-sm font-medium text-muted-foreground">还没有作品</p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground/70">
              生成的第一张图片会自动保存在这里
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 p-3">
            <AnimatePresence initial={false}>
              {history.map((record) => (
                <motion.button
                  layout
                  key={record.id}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.22 }}
                  onClick={() => setSelectedId(record.id)}
                  className={cn(
                    'group relative aspect-square overflow-hidden rounded-xl border bg-muted/40 text-left transition-all duration-200 hover:z-10 hover:shadow-glow',
                    selectedId === record.id
                      ? 'border-primary ring-2 ring-primary/40'
                      : 'border-border hover:border-primary/40',
                  )}
                >
                  {record.image_url ? (
                    <img
                      src={record.image_url}
                      alt={record.prompt}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-cyan-500/10 to-purple-500/10">
                      {record.status === 'failed' ? (
                        <ImageOff className="h-5 w-5 text-red-500/70" />
                      ) : (
                        <Loader2 className="h-5 w-5 animate-spin text-primary" />
                      )}
                      <span className="text-[10px] text-muted-foreground">
                        {record.status === 'failed' ? '失败' : '生成中'}
                      </span>
                    </div>
                  )}

                  {/* 状态角标 */}
                  {record.status === 'running' && (
                    <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-md bg-slate-900/70 px-1.5 py-0.5 text-[9px] font-medium text-cyan-300 backdrop-blur-sm">
                      <Loader2 className="h-2.5 w-2.5 animate-spin" /> 生成中
                    </span>
                  )}
                  {record.seed >= 0 && (
                    <span className="absolute bottom-1.5 left-1.5 rounded-md bg-slate-900/70 px-1.5 py-0.5 font-mono text-[9px] text-white/85 opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
                      #{record.seed.toString().slice(-6)}
                    </span>
                  )}
                  <ThumbnailActions record={record} />
                </motion.button>
              ))}
            </AnimatePresence>
          </div>
        )}
      </ScrollArea>

      {/* 底部统计 */}
      {history.length > 0 && (
        <div className="border-t border-border px-4 py-2.5 text-[10px] text-muted-foreground">
          <div className="flex items-center justify-between">
            <span>共 {history.length} 张作品</span>
            <span className="font-mono">
              {history.filter((r) => r.status === 'completed').length} 已完成
            </span>
          </div>
        </div>
      )}
    </aside>
  )
}
