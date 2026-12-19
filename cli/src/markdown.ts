/**
 * Formats the assistant's Markdown for the terminal: headings, lists, tables and highlighted code blocks.
 * Images are shown as text and never fetched, since replies quote web pages.
 *
 * Tables are drawn to fit the chat width: columns keep their natural width when they fit, and otherwise the
 * widest ones give up space and wrap inside their cells. A table wider than the window would be cut into pieces
 * by the line wrapping that follows, which breaks its borders.
 */
import Table from 'cli-table3'
import { Marked, type Tokens } from 'marked'
import { markedTerminal } from 'marked-terminal'
import stringWidth from 'string-width'
import wrapAnsi from 'wrap-ansi'

const NARROWEST = 4
const LONGEST_WORD = 16

/**
 * Splits `available` columns between table columns. Each wants its natural width and needs at least `minimum` (its
 * longest word, within limits). When not all fit, every column gets its minimum and the rest goes to each column
 * in proportion to how much more it wants, so a long description gets more room than a short name.
 */
export function fitColumns(wanted: number[], minimum: number[], available: number): number[] {
  const sum = (list: number[]) => list.reduce((total, n) => total + n, 0)
  if (sum(wanted) <= available) return wanted
  const least = wanted.map((want, i) => Math.min(want, minimum[i]))
  if (sum(least) >= available) return least.map((n) => Math.max(3, Math.floor((available * n) / sum(least))))
  const more = wanted.map((want, i) => want - least[i])
  const spare = available - sum(least)
  return least.map((n, i) => n + Math.floor((spare * more[i]) / sum(more)))
}

function create(width: number) {
  const marked = new Marked(
    markedTerminal({ tab: 2, emoji: false, image: (href, _title, text) => `[image: ${text || href}]` }),
  )
  marked.use({
    renderer: {
      table(this: { parser: { parseInline: (tokens: Tokens.Generic[]) => string } }, token: Tokens.Table) {
        const cell = (c: Tokens.TableCell) => this.parser.parseInline(c.tokens).trim()
        const head = token.header.map(cell)
        const rows = token.rows.map((row) => row.map(cell))
        // Each cell has one space of padding on both sides, and there is a border before every column and after the last.
        const wanted = head.map((h, i) => Math.max(stringWidth(h), ...rows.map((row) => stringWidth(row[i] ?? ''))) + 2)
        const available = Math.max(head.length * 3, width - head.length - 1)
        // A long word (a URL, say) may wrap mid-word rather than squeeze the other columns.
        const longestWord = (text: string) => Math.max(0, ...text.split(/\s+/).map((word) => stringWidth(word)))
        const minimum = head.map((h, i) => Math.min(LONGEST_WORD, Math.max(NARROWEST, longestWord(h), ...rows.map((row) => longestWord(row[i] ?? '')))) + 2)
        const colWidths = fitColumns(wanted, minimum, available)
        // Wrapped here rather than by the table, which cuts words longer than the cell (URLs) with "…".
        const fit = (text: string, i: number) => wrapAnsi(text, Math.max(1, colWidths[i] - 2), { hard: true, trim: true })
        const table = new Table({
          head: head.map(fit),
          colWidths,
          style: { head: ['cyan', 'bold'], border: ['gray'] },
        })
        for (const row of rows) table.push(head.map((_, i) => fit(row[i] ?? '', i)))
        return `${table.toString()}\n\n`
      },
    },
  })
  return marked
}

const byWidth = new Map<number, Marked>()

export function renderMarkdown(text: string, width = 80): string {
  if (!text.trim()) return ''
  let marked = byWidth.get(width)
  if (!marked) {
    if (byWidth.size > 8) byWidth.clear()
    marked = create(width)
    byWidth.set(width, marked)
  }
  try {
    return (marked.parse(text, { async: false }) as string).trim()
  } catch {
    // Half-written Markdown during streaming: show it as it is.
    return text.trim()
  }
}
