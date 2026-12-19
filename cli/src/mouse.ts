/**
 * Mouse wheel support for the full-screen chat.
 *
 * In the alternate screen most terminals turn the wheel into ↑ ↓ key presses, which would walk the input history.
 * Asking for mouse reports (SGR mode 1006) makes the terminal send wheel events instead. Ink has no mouse support, so
 * the reports are taken out of stdin before Ink's key parser sees them, and only the wheel is passed on.
 *
 * While mouse reports are on, most terminals select text with Shift+drag instead of a plain drag.
 */

type Listener = (direction: -1 | 1) => void

const listeners = new Set<Listener>()
// ESC [ < button ; column ; row M (press) or m (release).
const REPORT = /\x1b\[<(\d+);\d+;\d+[Mm]/g
const ON = '\x1b[?1000h\x1b[?1006h'
const OFF = '\x1b[?1006l\x1b[?1000l'

/** Calls listener with -1 for wheel up and 1 for wheel down. Returns the unsubscribe function. */
export function onWheel(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function strip(chunk: string): string {
  return chunk.replace(REPORT, (_, code: string) => {
    const button = Number(code)
    // 64 is wheel up and 65 wheel down; bits 4, 8 and 16 are Shift, Alt and Ctrl.
    if (button & 64) {
      const direction = (button & 3) === 0 ? -1 : (button & 3) === 1 ? 1 : 0
      if (direction) for (const listener of listeners) listener(direction)
    }
    return ''
  })
}

/**
 * On Windows, Node only passes mouse reports (and keys like Shift+Tab) through from 22.17 and 24.2, which read the
 * console in VT mode. Older versions drop them. Returns a warning to show, or null when the wheel can work.
 */
export function windowsInputWarning(platform = process.platform, version = process.versions.node): string | null {
  if (platform !== 'win32') return null
  const [major, minor] = version.split('.').map(Number)
  const ok = major > 24 || (major === 24 && minor >= 2) || (major === 22 && minor >= 17)
  if (ok) return null
  return `Node ${version} on Windows drops mouse wheel and Shift+Tab input. Update Node to 22.17+ or 24.2+ to scroll with the wheel; until then use PgUp/PgDn and Alt+M.`
}

let stop: (() => void) | undefined

/** Turns mouse reports on. Returns a function that turns them off again; it also runs when the process exits. */
export function startMouse(stdin: NodeJS.ReadStream = process.stdin, stdout: NodeJS.WriteStream = process.stdout) {
  if (stop || !stdin.isTTY || !stdout.isTTY) return stop ?? (() => {})
  const read = stdin.read.bind(stdin)
  // Ink reads stdin with read() in a loop, so filtering there covers every chunk it parses.
  stdin.read = ((size?: number) => {
    const chunk = read(size)
    if (typeof chunk === 'string') return strip(chunk)
    if (Buffer.isBuffer(chunk)) return Buffer.from(strip(chunk.toString('utf8')), 'utf8')
    return chunk
  }) as typeof stdin.read
  stdout.write(ON)
  const off = () => {
    if (!stop) return
    stop = undefined
    stdin.read = read as typeof stdin.read
    stdout.write(OFF)
    process.off('exit', off)
  }
  process.on('exit', off)
  stop = off
  return off
}
