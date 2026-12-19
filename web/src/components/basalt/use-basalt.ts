'use client'

import { useEffect, useRef, useState } from 'react'
import type { BasaltState, LogLine } from '@phuc/shared/basalt'

const RETRY_MS = 3000
const LOG_LINES_KEPT = 1000

export type Connection = 'connecting' | 'live' | 'offline'

/**
 * Follows one server-sent event stream and reopens it a few seconds after any failure. EventSource's own retry
 * is not used: it gives up on an error reply (Basalt stopped), and it would reopen the old address, without the
 * newest log cursor.
 */
function useEventStream(url: () => string, event: string, onData: (data: unknown) => void): Connection {
  const [connection, setConnection] = useState<Connection>('connecting')
  const urlRef = useRef(url)
  const onDataRef = useRef(onData)
  useEffect(() => {
    urlRef.current = url
    onDataRef.current = onData
  })

  useEffect(() => {
    let source: EventSource | null = null
    let retry: ReturnType<typeof setTimeout> | undefined
    let stopped = false

    const open = () => {
      source = new EventSource(urlRef.current())
      source.addEventListener(event, (message) => {
        setConnection('live')
        try {
          onDataRef.current(JSON.parse((message as MessageEvent<string>).data))
        } catch {
          // one malformed frame: wait for the next
        }
      })
      source.onerror = () => {
        setConnection('offline')
        source?.close()
        if (!stopped) retry = setTimeout(open, RETRY_MS)
      }
    }
    open()
    return () => {
      stopped = true
      clearTimeout(retry)
      source?.close()
    }
  }, [event])

  return connection
}

export function useBasaltState(): { state: BasaltState | null; connection: Connection } {
  const [state, setState] = useState<BasaltState | null>(null)
  const connection = useEventStream(
    () => '/api/basalt/state',
    'state',
    (data) => setState(data as BasaltState),
  )
  return { state, connection }
}

type LogFrame = { lines?: LogLine[]; next?: number; instance_id?: string; reset?: boolean; dropped?: boolean }

export function useBasaltLogs(): LogLine[] {
  const [lines, setLines] = useState<LogLine[]>([])
  const cursor = useRef<{ next?: number; instance?: string }>({})
  useEventStream(
    () => {
      const { next, instance } = cursor.current
      const query = new URLSearchParams()
      if (next !== undefined) query.set('after', String(next))
      if (instance) query.set('instance', instance)
      return `/api/basalt/logs${query.size ? `?${query}` : ''}`
    },
    'logs',
    (data) => {
      const frame = data as LogFrame
      const fresh = frame.lines ?? []
      const known = cursor.current.instance
      const restarted = Boolean(frame.reset) || (known !== undefined && frame.instance_id !== known)
      setLines((old) => {
        const kept = restarted ? [] : old
        const last = kept.at(-1)?.id ?? -1
        return [...kept, ...fresh.filter((line) => line.id > last)].slice(-LOG_LINES_KEPT)
      })
      cursor.current = { next: frame.next, instance: frame.instance_id }
    },
  )
  return lines
}
