import { motion } from 'framer-motion'
import { TopNav } from '@/components/layout/TopNav'
import { ControlPanel } from '@/components/sidebar/ControlPanel'
import { CanvasPreview } from '@/components/canvas/CanvasPreview'
import { HistoryGallery } from '@/components/gallery/HistoryGallery'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AppProvider } from '@/store/useAppStore'

export default function App() {
  return (
    <AppProvider>
      <TooltipProvider delayDuration={250}>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4 }}
          className="flex h-screen flex-col overflow-hidden"
        >
          <TopNav />
          <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 sm:p-4 lg:flex-row lg:overflow-hidden">
            {/* 移动端给固定高度，桌面端铺满 */}
            <div className="h-[600px] shrink-0 lg:h-full">
              <ControlPanel />
            </div>
            <CanvasPreview />
            <div className="h-[460px] shrink-0 lg:h-full">
              <HistoryGallery />
            </div>
          </main>
        </motion.div>
      </TooltipProvider>
    </AppProvider>
  )
}
