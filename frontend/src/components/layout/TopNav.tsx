import { motion } from 'framer-motion'
import { Moon, Sparkles, Sun, Wifi, WifiOff } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useApp } from '@/store/useAppStore'
import { Separator } from '@/components/ui/separator'
import { SettingsDialog } from '@/components/layout/SettingsDialog'

function ConnectionBadge() {
  const { status, wsConnected } = useApp()
  const online = status?.comfyui_online ?? false
  const label =
    status?.mode === 'api' ? '接口已配置' : online ? '已连接' : '服务已就绪'

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex items-center gap-2">
          <Badge variant={online ? 'success' : 'secondary'} className="gap-2 px-3 py-1">
            <span className="relative flex h-2 w-2">
              {online && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 dark:bg-emerald-400 opacity-60" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  online ? 'bg-emerald-500 dark:bg-emerald-400' : 'bg-sky-400'
                }`}
              />
            </span>
            <span className="hidden sm:inline">{label}</span>
          </Badge>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="text-muted-foreground">
                {wsConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              </span>
            </TooltipTrigger>
            <TooltipContent>{wsConnected ? '实时通道已连接' : '实时通道断开，正在重连'}</TooltipContent>
          </Tooltip>
        </div>
      </TooltipTrigger>
      <TooltipContent>{status?.message ?? '正在检测后端状态…'}</TooltipContent>
    </Tooltip>
  )
}

export function TopNav() {
  const { theme, toggleTheme } = useApp()

  return (
    <motion.header
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      className="sticky top-0 z-40 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-card/70 px-4 backdrop-blur-xl sm:px-6"
    >
      {/* Logo */}
      <div className="flex items-center gap-3">
        <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-brand-gradient shadow-glow">
          <Sparkles className="h-5 w-5 text-white" strokeWidth={2.2} />
          <div className="absolute -inset-1 -z-10 rounded-xl bg-brand-gradient opacity-40 blur-md" />
        </div>
        <div className="leading-tight">
          <div className="text-lg font-extrabold tracking-tight">
            <span className="gradient-text">Pix</span>
            <span className="text-foreground">Forge</span>
          </div>
          <div className="hidden text-[10px] font-medium tracking-[0.18em] text-muted-foreground sm:block">
            LOCAL AI STUDIO
          </div>
        </div>
        <Separator orientation="vertical" className="mx-2 hidden h-6 md:block" />
        <span className="hidden text-sm font-medium text-muted-foreground md:block">
          文生图工作台
        </span>
      </div>

      {/* 右侧状态与操作 */}
      <div className="flex items-center gap-2 sm:gap-3">
        <ConnectionBadge />

        <SettingsDialog />

        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" className="rounded-xl" onClick={toggleTheme}>
              <motion.span
                key={theme}
                initial={{ rotate: -90, opacity: 0 }}
                animate={{ rotate: 0, opacity: 1 }}
                transition={{ duration: 0.25 }}
              >
                {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
              </motion.span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>{theme === 'dark' ? '切换浅色主题' : '切换深色主题'}</TooltipContent>
        </Tooltip>
      </div>
    </motion.header>
  )
}
