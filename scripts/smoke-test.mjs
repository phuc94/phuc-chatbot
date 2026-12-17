// Checks a running dev server: streaming, memory within a thread, isolation between threads, tool calling.
const base = process.env.MASTRA_URL ?? 'http://localhost:4111'
const run = Date.now()
const resource = `smoke-${run}`
let failed = false

async function ask(thread, text) {
  const start = performance.now()
  const res = await fetch(`${base}/api/agents/assistant/stream`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: text }], memory: { thread, resource } }),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`)

  const out = { text: '', deltas: 0, firstMs: 0, lastMs: 0, tools: [], errors: [], types: new Set() }
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const bytes of res.body) {
    buffer += decoder.decode(bytes, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop()
    for (const line of lines) {
      if (!line.startsWith('data: ') || line.includes('[DONE]')) continue
      const chunk = JSON.parse(line.slice(6))
      out.types.add(chunk.type)
      if (chunk.type === 'text-delta') {
        out.text += chunk.payload.text
        out.deltas++
        out.lastMs = performance.now() - start
        out.firstMs ||= out.lastMs
      }
      if (chunk.type === 'tool-result') out.tools.push(`${chunk.payload.toolName} -> ${JSON.stringify(chunk.payload.result)}`)
      if (chunk.type === 'error' || chunk.type === 'tool-error') out.errors.push(JSON.stringify(chunk.payload))
    }
  }
  console.log(`\n> ${text}\n${out.text.trim()}`)
  for (const tool of out.tools) console.log(`  [tool] ${tool}`)
  for (const error of out.errors) console.log(`  [error] ${error}`)
  console.log(`  [${out.deltas} text chunks, first at ${(out.firstMs / 1000).toFixed(1)}s, last at ${(out.lastMs / 1000).toFixed(1)}s]`)
  if (process.env.DEBUG) console.log(`  [chunk types: ${[...out.types].join(', ')}]`)
  return out
}

function check(name, ok) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`)
  failed ||= !ok
}

const main = `smoke-${run}-a`
const first = await ask(main, 'Hi! My name is Phuc and my favourite fruit is rambutan. In two sentences, what can you help me with?')
check('streams a reply in several chunks', first.deltas > 3 && first.lastMs > first.firstMs)

const recall = await ask(main, 'What is my name, and what is my favourite fruit?')
check('remembers earlier messages in the same thread', /phuc/i.test(recall.text) && /rambutan/i.test(recall.text))

const other = await ask(`smoke-${run}-b`, 'What is my favourite fruit? If you do not know, just say so.')
check('does not leak memory into another thread', other.text.length > 0 && !/rambutan/i.test(other.text))

const time = await ask(`smoke-${run}-c`, 'What time is it right now in Tokyo?')
check('calls the current time tool and answers', time.tools.length > 0 && time.text.length > 0)

process.exitCode = failed ? 1 : 0
