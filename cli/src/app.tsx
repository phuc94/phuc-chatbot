/**
 * The interactive chat, drawn full screen (Ink's alternate screen, like vim or less): the chat fills the screen
 * above the input bar, newest lines at the bottom, and PgUp / PgDn scroll back. The input and status line are
 * always the last rows. When the CLI quits, the terminal looks as it did before.
 *
 * Replies run on the web server, the same way as in the browser: chats, history and approvals are shared, and a
 * reply keeps going if the CLI loses its connection.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Box, Text, useApp, useBoxMetrics, useInput, useWindowSize } from 'ink'
import TextInput from 'ink-text-input'
import { type ChatApi, messageOf } from '@phuc/shared/api'
import { applyEvent, type Chat, EMPTY_CHAT, startTurn } from '@phuc/shared/chat-state'
import {
  autoDecision,
  isPermissionMode,
  nextPermissionMode,
  PERMISSION_MODE_DESCRIPTIONS,
  PERMISSION_MODE_LABELS,
  PERMISSION_MODES,
  type PermissionMode,
} from '@phuc/shared/permissions'
import {
  type ChatEvent,
  isThinkingEffort,
  THINKING_EFFORT_LABELS,
  THINKING_EFFORTS,
  type ThinkingEffort,
  type ThreadSummary,
} from '@phuc/shared/types'
import { type BasaltConnection, followBasalt, readReply } from './client.ts'
import { HELP, suggest } from './commands.ts'
import { saveEffort, saveMode, workspaceFolder } from './config.ts'
import { onWheel, windowsInputWarning } from './mouse.ts'
import { type Item, itemLines, liveLines, type Part } from './transcript.ts'
import { ApprovalPrompt, BasaltLine, Suggestions } from './view.tsx'

type Live = { chat: Chat; parts: Part[] }

/** A list to choose from with the arrow keys: saved chats, modes, efforts. It disappears once closed. */
type Picker = {
  title: string
  items: { key: string; label: string; note?: string; current?: boolean }[]
  index: number
  hint: string
  onPick: (index: number) => void
  /** When set, "d" deletes the chosen item after a y/n confirmation. Resolves once it is deleted. */
  onDelete?: (index: number) => Promise<void>
  /** The item waiting for the y/n answer to "d". */
  confirming?: number
}

/** "a" on an approval: file edits switch to Accept edits, anything else to Auto. */
const alwaysModeFor = (tool: string): PermissionMode => (autoDecision('edits', tool) ? 'edits' : 'auto')

const PICKER_ROWS = 12
const inputWarning = windowsInputWarning()
const SUGGESTION_ROWS = 8
/** How far PgUp and PgDn move, as a share of the chat area. */
const PAGE = 0.8
const WHEEL_LINES = 3

let nextKey = 0
const key = () => String(nextKey++)

function addPart(parts: Part[], event: ChatEvent): Part[] {
  if (event.type === 'tool') return [...parts, { type: 'tool', name: event.name }]
  if (event.type !== 'text') return parts
  const last = parts.at(-1)
  return last?.type === 'text' ? [...parts.slice(0, -1), { type: 'text', text: last.text + event.text }] : [...parts, { type: 'text', text: event.text }]
}

type Props = {
  api: ChatApi
  url: string
  initialThreadId?: string
  initialEffort: ThinkingEffort
  initialMode: PermissionMode
  initialWorkspace?: string
  /** Called with the chat as text whenever it changes, so main.tsx can print it after quitting. */
}

const MODE_COLORS: Record<PermissionMode, string> = { ask: 'gray', edits: 'cyan', auto: 'red', plan: 'yellow' }

/** The approval waiting for the user. One the permission mode answers by itself is not shown. */
function waitingApproval(chat: Chat, mode: PermissionMode) {
  return chat.messages.at(-1)?.approvals?.find((a) => a.state === 'pending' && autoDecision(mode, a.tool) === null)
}

/** A usable size even when the terminal reports none. */
const size = (value: number | undefined, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback

export function App({ api, url, initialThreadId, initialEffort, initialMode, initialWorkspace }: Props) {
  const { exit } = useApp()
  const [items, setItems] = useState<Item[]>(() => [
    { key: key(), kind: 'banner', text: `\x1b[1;36mphuc\x1b[22;39m\x1b[2m · ${url} · /help for commands · wheel or PgUp/PgDn to scroll\x1b[22m` },
    ...(inputWarning ? [{ key: key(), kind: 'notice' as const, text: inputWarning, tone: 'error' as const }] : []),
  ])
  /** Rows scrolled up from the newest line. 0 follows the chat as it grows. */
  const [scroll, setScroll] = useState(0)
  const skipTyped = useRef(false)
  const [tick, setTick] = useState(0)
  const [threadId, setThreadId] = useState(() => initialThreadId ?? crypto.randomUUID())
  const [title, setTitle] = useState<string | null>(null)
  const [live, setLiveState] = useState<Live | null>(null)
  const [input, setInput] = useState('')
  const [effort, setEffort] = useState(initialEffort)
  const [mode, setModeState] = useState(initialMode)
  const modeRef = useRef(initialMode)
  const [workspace, setWorkspace] = useState(initialWorkspace)
  const [showThinking, setShowThinking] = useState(false)
  const [picker, setPicker] = useState<Picker | null>(null)
  const [deciding, setDeciding] = useState(false)
  const [basaltOn, setBasaltOn] = useState(false)
  const [basalt, setBasalt] = useState<BasaltConnection>({ state: null, error: '' })
  const [exitArmed, setExitArmed] = useState(false)
  /** Changing it redraws the input, which puts the cursor at the end after Tab or ↑. */
  const [inputKey, setInputKey] = useState(0)
  const [selected, setSelected] = useState(0)
  const [suggestionsClosed, setSuggestionsClosed] = useState(false)
  const history = useRef<string[]>([])
  const historyIndex = useRef<number | null>(null)
  const windowSize = useWindowSize()
  const rows = size(windowSize.rows, size(process.stdout.rows, 24))
  const width = Math.max(20, size(windowSize.columns, size(process.stdout.columns, 80)))

  // The reply being written, also for code that runs after awaits.
  const liveRef = useRef<Live | null>(null)
  const setLive = useCallback((change: Live | null | ((live: Live) => Live)) => {
    const next = typeof change === 'function' ? (liveRef.current ? change(liveRef.current) : null) : change
    liveRef.current = next
    setLiveState(next)
  }, [])

  const print = useCallback((...added: Item[]) => setItems((all) => [...all, ...added]), [])
  const notice = useCallback(
    (text: string, tone?: 'error' | 'muted' | 'heading') => print({ key: key(), kind: 'notice', text, tone }),
    [print],
  )

  const answering = live !== null
  const pending = live ? waitingApproval(live.chat, mode) : undefined
  const suggestions = !picker && !pending && !suggestionsClosed ? suggest(input) : []

  const refreshTitle = useCallback(
    async (id: string) => {
      const threads = await api.listThreads().catch(() => null)
      const found = threads?.find((thread) => thread.id === id)
      if (found) setTitle(found.title)
    },
    [api],
  )

  /** Follows a reply until it ends, then prints it with the rest of the chat. */
  const follow = useCallback(
    async (id: string, response: Response) => {
      try {
        const result = await readReply(api, id, response, (event) => {
          setLive((current) => ({ chat: applyEvent(current.chat, event), parts: addPart(current.parts, event) }))
        })
        if (result === 'finished') {
          // The reply ended while the connection was down: the saved chat has all of it.
          const reply = (await api.getThread(id)).messages.at(-1)
          if (reply?.role === 'assistant') setLive((current) => ({ chat: { ...current.chat, messages: [current.chat.messages[0], reply] }, parts: [] }))
        }
      } catch (error) {
        setLive((current) => ({ ...current, chat: applyEvent(current.chat, { type: 'error', message: messageOf(error) }) }))
      }
      const finished = liveRef.current
      setLive(null)
      setDeciding(false)
      const reply = finished?.chat.messages.at(-1)
      if (finished && reply) print({ key: key(), kind: 'message', message: reply, parts: finished.parts.length ? finished.parts : undefined })
      void refreshTitle(id)
    },
    [api, print, refreshTitle, setLive],
  )

  const send = useCallback(
    async (text: string) => {
      const id = threadId
      const turn = startTurn(EMPTY_CHAT, text)
      print({ key: key(), kind: 'message', message: turn.messages[0] })
      setLive({ chat: turn, parts: [] })
      let response: Response
      try {
        response = await api.send({ threadId: id, message: text, effort, mode: modeRef.current, workspace })
      } catch (error) {
        const failed = applyEvent(turn, { type: 'error', message: messageOf(error) })
        setLive(null)
        print({ key: key(), kind: 'message', message: failed.messages[1] })
        return
      }
      await follow(id, response)
    },
    [api, effort, follow, print, setLive, threadId, workspace],
  )

  const open = useCallback(
    async (thread: { id: string; title?: string }) => {
      try {
        const { messages, pending: question } = await api.getThread(thread.id)
        setThreadId(thread.id)
        setTitle(thread.title ?? null)
        notice(`── ${thread.title ?? 'Saved chat'} ──`, 'heading')
        print(...messages.map((message): Item => ({ key: key(), kind: 'message', message })))
        if (!thread.title) void refreshTitle(thread.id)
        if (question === null) return
        // A reply is still being written, perhaps started in the browser: follow it here.
        const turn = startTurn(EMPTY_CHAT, question)
        print({ key: key(), kind: 'message', message: turn.messages[0] })
        setLive({ chat: turn, parts: [] })
        const response = await api.follow(thread.id)
        if (response.status === 204) {
          setLive(null)
          const saved = await api.getThread(thread.id)
          const reply = saved.messages.at(-1)
          if (reply?.role === 'assistant') print({ key: key(), kind: 'message', message: reply })
          return
        }
        await follow(thread.id, response)
      } catch (error) {
        setLive(null)
        notice(messageOf(error), 'error')
      }
    },
    [api, follow, notice, print, refreshTitle, setLive],
  )

  const stop = useCallback(async () => {
    if (!liveRef.current?.chat.canStop) return
    setLive((current) => ({ ...current, chat: { ...current.chat, canStop: false } }))
    await api.stop(threadId).catch((error) => notice(messageOf(error), 'error'))
  }, [api, notice, setLive, threadId])

  /** Switches the mode for new messages and for the reply being written, where the server answers what it can. */
  const changeMode = useCallback(
    (next: PermissionMode) => {
      modeRef.current = next
      setModeState(next)
      saveMode(next)
      if (liveRef.current) void api.setMode(threadId, next).catch((error) => notice(messageOf(error), 'error'))
    },
    [api, notice, threadId],
  )

  const decide = useCallback(
    async (approved: boolean) => {
      const approval = liveRef.current ? waitingApproval(liveRef.current.chat, modeRef.current) : undefined
      if (!approval || deciding) return
      setDeciding(true)
      try {
        await api.decide(threadId, approval.id, approved)
      } catch (error) {
        notice(messageOf(error), 'error')
      } finally {
        setDeciding(false)
      }
    },
    [api, deciding, notice, threadId],
  )

  function openThreadPicker(list: ThreadSummary[]) {
    let threads = list
    setPicker({
      title: 'Saved chats',
      items: threads.map((t) => ({ key: t.id, label: t.title, note: new Date(t.updatedAt).toLocaleString(), current: t.id === threadId })),
      index: 0,
      hint: 'Enter to open · d to delete · Esc to cancel',
      onPick: (i) => void open(threads[i]),
      onDelete: async (i) => {
        const thread = threads[i]
        await api.deleteThread(thread.id)
        threads = threads.filter((_, at) => at !== i)
        if (thread.id === threadId) {
          // The open chat is gone: what is typed next starts a new one.
          setThreadId(crypto.randomUUID())
          setTitle(null)
        }
        notice(`Deleted "${thread.title}"${thread.id === threadId ? ' · a new chat starts' : ''}`, 'muted')
        setPicker((current) => {
          if (!current) return current
          if (!threads.length) return null
          const items = current.items.filter((_, at) => at !== i)
          return { ...current, items, index: Math.min(i, items.length - 1), confirming: undefined }
        })
        if (!threads.length) notice('No saved chats left.', 'muted')
      },
    })
  }

  function chooseEffort(next: ThinkingEffort) {
    setEffort(next)
    saveEffort(next)
    notice(`Thinking effort: ${THINKING_EFFORT_LABELS[next]}`, 'muted')
  }

  function chooseMode(next: PermissionMode) {
    changeMode(next)
    notice(`Permission mode: ${PERMISSION_MODE_LABELS[next]}`, 'muted')
  }

  function command(line: string) {
    const [name, ...rest] = line.slice(1).split(/\s+/)
    const arg = rest.join(' ').trim()
    const busy = () => {
      notice('Wait for the reply to finish, or press Esc to stop it.', 'muted')
      return true
    }
    switch (name) {
      case 'help':
      case '?':
        return notice(HELP, 'muted')
      case 'new':
        if (answering) return busy()
        setThreadId(crypto.randomUUID())
        setTitle(null)
        return notice('── New chat ──', 'heading')
      case 'threads':
      case 'chats':
        if (answering) return busy()
        return void api
          .listThreads()
          .then((threads) => (threads.length ? openThreadPicker(threads) : notice('No saved chats yet.', 'muted')))
          .catch((error) => notice(messageOf(error), 'error'))
      case 'effort': {
        if (!arg) {
          return setPicker({
            title: 'Thinking effort',
            items: THINKING_EFFORTS.map((e) => ({ key: e, label: THINKING_EFFORT_LABELS[e], current: e === effort })),
            index: THINKING_EFFORTS.indexOf(effort),
            hint: 'Enter to choose · Esc to cancel',
            onPick: (i) => chooseEffort(THINKING_EFFORTS[i]),
          })
        }
        if (!isThinkingEffort(arg)) return notice(`Thinking effort must be one of: ${THINKING_EFFORTS.join(', ')}.`, 'error')
        return chooseEffort(arg)
      }
      case 'mode': {
        if (!arg) {
          return setPicker({
            title: 'Permission mode',
            items: PERMISSION_MODES.map((m) => ({
              key: m,
              label: PERMISSION_MODE_LABELS[m],
              note: PERMISSION_MODE_DESCRIPTIONS[m],
              current: m === mode,
            })),
            index: PERMISSION_MODES.indexOf(mode),
            hint: 'Enter to choose · Esc to cancel · Shift+Tab or Alt+M also cycles modes',
            onPick: (i) => chooseMode(PERMISSION_MODES[i]),
          })
        }
        if (!isPermissionMode(arg)) return notice(`Mode must be one of: ${PERMISSION_MODES.join(', ')}.`, 'error')
        return chooseMode(arg)
      }
      case 'workspace':
      case 'cd': {
        if (!arg) {
          return notice(
            workspace ? `Workspace: ${workspace}` : 'Workspace: the server default (WORKSPACE_DIR in .env). /workspace <dir> changes it.',
            'muted',
          )
        }
        if (arg === 'default' || arg === 'reset') {
          setWorkspace(undefined)
          return notice('Workspace: the server default (WORKSPACE_DIR).', 'muted')
        }
        try {
          const dir = workspaceFolder(arg)
          setWorkspace(dir)
          return notice(`Workspace: ${dir}\nFile changes and commands there still ask for your yes.`, 'muted')
        } catch (error) {
          return notice((error as Error).message, 'error')
        }
      }
      case 'basalt':
        setBasaltOn((on) => !on)
        return
      case 'thinking':
        setShowThinking(!showThinking)
        return notice(showThinking ? 'Thinking is hidden.' : 'Thinking is shown.', 'muted')
      case 'stop':
        return void stop()
      case 'exit':
      case 'quit':
      case 'q':
        return exit()
      default:
        return notice(`Unknown command /${name}. Type /help for the list.`, 'error')
    }
  }

  function typeInput(value: string) {
    if (skipTyped.current) {
      skipTyped.current = false
      return
    }
    changeInput(value)
  }

  function changeInput(value: string) {
    setInput(value)
    setSelected(0)
    setSuggestionsClosed(false)
    historyIndex.current = null
  }

  function replaceInput(value: string) {
    changeInput(value)
    setInputKey((k) => k + 1)
  }

  function submit(value: string) {
    let text = value.trim()
    // Enter on a suggestion runs it: "/ef" runs /effort. "/workspace " with nothing after it runs as typed.
    const choice = suggestions[selected]
    if (choice && !/ $/.test(value)) text = choice.completion.trim()
    if (!text) return
    changeInput('')
    if (history.current.at(-1) !== text) history.current.push(text)
    if (text.startsWith('/')) return command(text)
    if (answering) return notice('Still answering. Press Esc to stop it first.', 'muted')
    setScroll(0)
    void send(text)
  }

  useInput((char, keys) => {
    if (keys.pageUp || keys.pageDown) {
      const step = Math.max(1, Math.floor(chatRows * PAGE))
      // Snap the last few rows so PgDn always lands back on the newest line.
      setScroll((at) => {
        const next = Math.min(maxScroll, at + (keys.pageUp ? step : -step))
        return next < 3 ? 0 : next
      })
      return
    }
    // Windows consoles often send Shift+Tab as a plain Tab, so Alt+M cycles modes too.
    const altM = keys.meta && char === 'm'
    if ((keys.shift && keys.tab) || altM) {
      // The text input sees Alt+M as a typed "m": drop that one change.
      // Which of the two key handlers runs first is up to Ink, so cover both orders.
      if (altM) {
        skipTyped.current = true
        queueMicrotask(() => (skipTyped.current = false))
        setInput(input)
        setInputKey((k) => k + 1)
      }
      changeMode(nextPermissionMode(modeRef.current))
      return
    }
    if (suggestions.length && !picker) {
      if (keys.upArrow) return setSelected((i) => (i + suggestions.length - 1) % suggestions.length)
      if (keys.downArrow) return setSelected((i) => (i + 1) % suggestions.length)
      if (keys.tab) return replaceInput(suggestions[selected].completion)
      if (keys.escape && !answering) return setSuggestionsClosed(true)
    } else if (!picker && !pending && (keys.upArrow || keys.downArrow) && history.current.length) {
      // Earlier messages and commands, like a shell.
      const last = history.current.length - 1
      const at = historyIndex.current
      const next = keys.upArrow ? (at === null ? last : Math.max(0, at - 1)) : at === null ? null : at + 1 > last ? null : at + 1
      replaceInput(next === null ? '' : history.current[next])
      historyIndex.current = next
      return
    }
    if (keys.ctrl && char === 'c') {
      if (answering && liveRef.current?.chat.canStop) {
        void stop()
        return
      }
      if (exitArmed || !input) return exit()
      changeInput('')
      setExitArmed(true)
      setTimeout(() => setExitArmed(false), 2000)
      return
    }
    if (picker?.confirming !== undefined) {
      const at = picker.confirming
      if (char === 'y' || char === 'Y') {
        void picker.onDelete?.(at).catch((error) => {
          notice(messageOf(error), 'error')
          setPicker((current) => current && { ...current, confirming: undefined })
        })
      } else if (char === 'n' || char === 'N' || keys.escape) {
        setPicker({ ...picker, confirming: undefined })
      }
      return
    }
    if (picker) {
      if (picker.onDelete && (char === 'd' || char === 'D')) setPicker({ ...picker, confirming: picker.index })
      else if (keys.escape) setPicker(null)
      else if (keys.upArrow) setPicker({ ...picker, index: (picker.index + picker.items.length - 1) % picker.items.length })
      else if (keys.downArrow) setPicker({ ...picker, index: (picker.index + 1) % picker.items.length })
      else if (keys.return) {
        setPicker(null)
        picker.onPick(picker.index)
      }
      return
    }
    if (keys.escape && answering) {
      void stop()
      return
    }
    if (pending && !deciding) {
      if (char === 'y' || char === 'Y') void decide(true)
      else if (char === 'n' || char === 'N') void decide(false)
      else if (char === 'a' || char === 'A') {
        // Yes, and don't ask again for this kind of tool: the server answers this one by the new mode.
        changeMode(alwaysModeFor(pending.tool))
      }
    }
  })

  useEffect(() => {
    if (initialThreadId) void open({ id: initialThreadId })
    // Only once, at start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!basaltOn) return
    const controller = new AbortController()
    void followBasalt(api, controller.signal, setBasalt)
    return () => {
      controller.abort()
      setBasalt({ state: null, error: '' })
    }
  }, [api, basaltOn])

  // The spinner turns while a reply runs.
  useEffect(() => {
    if (!answering) return
    const timer = setInterval(() => setTick((t) => t + 1), 120)
    return () => clearInterval(timer)
  }, [answering])

  // Each printed item becomes rows once per width; only the reply being written is laid out on every change.
  const chatWidth = Math.max(10, width - 1)
  const cache = useRef(new Map<string, string[]>())
  const printedLines = useMemo(() => {
    const fresh = new Map<string, string[]>()
    const lines: string[] = []
    for (const item of items) {
      const id = `${item.key}|${chatWidth}|${showThinking}`
      const rendered = cache.current.get(id) ?? itemLines(item, chatWidth, showThinking)
      fresh.set(id, rendered)
      lines.push(...rendered)
    }
    cache.current = fresh
    return lines
  }, [items, chatWidth, showThinking])

  const liveReply = live?.chat.messages.at(-1)
  const lines = live && liveReply ? [...printedLines, ...liveLines(liveReply, live.parts, showThinking, chatWidth, tick)] : printedLines

  // The chat gets every row the bottom part (prompt, input, status) does not use.
  const bottomRef = useRef(null)
  const bottom = useBoxMetrics(bottomRef)
  // One row is left free at the very bottom, so Ink never draws a frame as tall as the terminal (it redraws the
  // whole screen on every change then, which flickers on Windows).
  const chatRows = Math.max(1, rows - 1 - (bottom.hasMeasured ? bottom.height : 5))
  const maxScroll = Math.max(0, lines.length - chatRows)

  // While scrolled up, new lines arrive below the view instead of moving it.
  const lineCount = useRef(lines.length)
  useEffect(() => {
    const grew = lines.length - lineCount.current
    lineCount.current = lines.length
    if (grew > 0) setScroll((at) => (at > 0 ? Math.min(at + grew, Math.max(0, lines.length - chatRows)) : 0))
  }, [lines.length, chatRows])

  // The mouse wheel scrolls the chat, three lines a notch.
  const maxScrollRef = useRef(maxScroll)
  maxScrollRef.current = maxScroll
  useEffect(
    () =>
      onWheel((direction) =>
        setScroll((at) => {
          const next = Math.max(0, Math.min(maxScrollRef.current, at - direction * WHEEL_LINES))
          return next < 3 && direction > 0 ? 0 : next
        }),
      ),
    [],
  )

  const at = Math.min(scroll, maxScroll)
  const visible = lines.slice(Math.max(0, lines.length - chatRows - at), lines.length - at)

  return (
    <Box flexDirection="column" height={rows - 1} width={width}>
      <Box flexDirection="column" height={chatRows} justifyContent="flex-end" overflow="hidden">
        <Text wrap="truncate-end">{visible.join('\n')}</Text>
      </Box>
      <Box ref={bottomRef} flexDirection="column" flexShrink={0}>
        {at > 0 && <Text color="yellow">{`  ↓ ${at} more lines below · scroll down or PgDn`}</Text>}
        {pending && (
          <ApprovalPrompt
            approval={pending}
            sending={deciding}
            width={width}
            maxRows={rows - 6}
            workspace={workspace}
            alwaysMode={alwaysModeFor(pending.tool)}
          />
        )}

        {picker && (
          <Box flexDirection="column" marginTop={1} borderStyle="round" borderColor="cyan" paddingX={1}>
            <Text bold>{picker.title}</Text>
            {(() => {
              const start = Math.min(Math.max(0, picker.index - PICKER_ROWS + 1), Math.max(0, picker.items.length - PICKER_ROWS))
              const labelWidth = Math.min(48, Math.max(...picker.items.map((item) => item.label.length + 2)))
              return picker.items.slice(start, start + PICKER_ROWS).map((item, offset) => {
                const selected = start + offset === picker.index
                return (
                  <Text key={item.key} color={selected ? 'cyan' : undefined} bold={selected}>
                    {selected ? '› ' : '  '}
                    {item.note ? `${item.label}${item.current ? ' ✓' : ''}`.padEnd(labelWidth) : `${item.label}${item.current ? ' ✓' : ''}`}
                    {item.note && <Text dimColor bold={false}>{`  ${item.note}`}</Text>}
                  </Text>
                )
              })
            })()}
            {picker.confirming !== undefined ? (
              <Text color="red">
                {`Delete "${picker.items[picker.confirming]?.label}"? This cannot be undone. `}
                <Text bold>y</Text>
                {' yes · '}
                <Text bold>n</Text>
                {' no'}
              </Text>
            ) : (
              <Text dimColor>{`↑ ↓ to move · ${picker.hint}`}</Text>
            )}
          </Box>
        )}

        {!picker && !pending && (
          <Box marginTop={1} borderStyle="round" borderColor={answering ? 'gray' : 'cyan'} paddingX={1}>
            <Text color="cyan">{'› '}</Text>
            <TextInput
              key={inputKey}
              value={input}
              onChange={typeInput}
              onSubmit={submit}
              placeholder={answering ? 'Answering… (Esc to stop)' : 'Ask anything, or type /help'}
            />
          </Box>
        )}

        {suggestions.length > 0 && <Suggestions items={suggestions} selected={selected} max={SUGGESTION_ROWS} />}
        {basaltOn && (
          <Box paddingX={1}>
            <BasaltLine state={basalt.state} error={basalt.error} />
          </Box>
        )}
        <Box paddingX={1}>
          <Text color={MODE_COLORS[mode]} bold={mode !== 'ask'}>
            {`⏵ ${PERMISSION_MODE_LABELS[mode]}`}
          </Text>
          <Text dimColor>
            {' (Shift+Tab / Alt+M)'} · {title ?? 'New chat'} · effort {effort} · workspace {workspace ?? 'default'}
            {exitArmed ? ' · press Ctrl+C again to quit' : ''}
          </Text>
        </Box>
      </Box>
    </Box>
  )
}
