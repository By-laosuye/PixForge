import { useEffect, useRef, useState } from 'react'
import type { ProgressEvent } from '@/types'

/** 连接后端 WebSocket，自动重连。onEvent 通过 ref 保持最新，避免重复连接。 */
export function useWebSocket(onEvent: (event: ProgressEvent) => void) {
  const [connected, setConnected] = useState(false)
  const callbackRef = useRef(onEvent)
  callbackRef.current = onEvent

  useEffect(() => {
    let closed = false
    let ws: WebSocket | null = null
    let timer: ReturnType<typeof setTimeout> | null = null

    const connect = () => {
      if (closed) return
      const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
      ws = new WebSocket(`${protocol}://${window.location.host}/ws`)
      ws.onopen = () => setConnected(true)
      ws.onmessage = (ev) => {
        try {
          callbackRef.current(JSON.parse(ev.data) as ProgressEvent)
        } catch {
          /* 忽略非法消息 */
        }
      }
      ws.onerror = () => ws?.close()
      ws.onclose = () => {
        setConnected(false)
        if (!closed) timer = setTimeout(connect, 2000)
      }
    }

    connect()
    return () => {
      closed = true
      if (timer) clearTimeout(timer)
      ws?.close()
    }
  }, [])

  return { connected }
}
