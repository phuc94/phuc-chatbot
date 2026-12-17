// Checks the running web app: login, protected routes, streaming, reconnecting, stopping, memory and deleting.
// Run with: npm run test:web
const base = process.env.WEB_URL ?? 'http://127.0.0.1:3100'
const password = process.env.APP_PASSWORD
let cookie = ''
let failed = false

function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
  failed ||= !ok
}

const call = (path, { body, ...init } = {}) =>
  fetch(base + path, {
    redirect: 'manual',
    ...init,
    headers: { cookie, ...(body && { 'content-type': 'application/json' }), ...init.headers },
    body: body && JSON.stringify(body),
  })

/** Reads a reply. onEvent may return true to disconnect early. */
async function read(response, onEvent = () => {}) {
  const out = { text: '', reasoning: '', tools: [], textEvents: 0, done: null, error: null, status: response.status }
  if (!response.ok) return { ...out, error: (await response.json()).error }
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const bytes of response.body) {
    buffer += decoder.decode(bytes, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop()
    for (const line of lines.filter(Boolean)) {
      const event = JSON.parse(line)
      if (event.type === 'text') {
        out.text += event.text
        out.textEvents++
      } else if (event.type === 'reasoning') out.reasoning += event.text
      else if (event.type === 'tool') out.tools.push(event.name)
      else if (event.type === 'error') out.error = event.message
      else if (event.type === 'done') out.done = event
      if (await onEvent(event, out)) return out
    }
  }
  return out
}

const ask = async (threadId, message, onEvent) =>
  read(await call('/api/chat', { method: 'POST', body: { threadId, message } }), onEvent)
const detail = async (id) => (await call(`/api/threads/${id}`)).json()

const a = crypto.randomUUID()
const b = crypto.randomUUID()

const home = await call('/')
check('home page sends visitors to login', home.status === 307 && home.headers.get('location')?.endsWith('/login'))
const open = [
  ['GET', '/api/threads'],
  ['GET', `/api/threads/${a}`],
  ['DELETE', `/api/threads/${a}`],
  ['GET', `/api/threads/${a}/stream`],
  ['POST', '/api/chat'],
  ['POST', '/api/chat/stop'],
]
const statuses = await Promise.all(open.map(async ([method, path]) => (await call(path, { method })).status))
check('every chat route needs a login', statuses.every((status) => status === 401), statuses.join(' '))

check('wrong password is refused', (await call('/api/login', { method: 'POST', body: { password: 'wrong' } })).status === 401)
const login = await call('/api/login', { method: 'POST', body: { password } })
const setCookie = login.headers.get('set-cookie') ?? ''
check('right password signs in', login.status === 200 && /httponly/i.test(setCookie) && /samesite=lax/i.test(setCookie))
cookie = setCookie.split(';')[0]
check('a changed cookie is refused', (await call('/api/threads', { headers: { cookie: `${cookie}x` } })).status === 401)
const foreign = await call('/api/chat', { method: 'POST', headers: { 'sec-fetch-site': 'cross-site' }, body: {} })
check('requests from other sites are refused', foreign.status === 403)

const first = await ask(a, 'My dog is called Bento. Reply in one short sentence.')
check('reply streams in pieces', first.textEvents > 3 && first.done?.stopped === false, `${first.textEvents} pieces`)
console.log(`      ${first.text}`)
const second = await ask(a, 'What is my dog called?')
check('remembers the same chat', /bento/i.test(second.text), second.text)
const other = await ask(b, 'What is my dog called? If you do not know, say so.')
check('chats stay separate', other.text && !other.error && !/bento/i.test(other.text), other.text)

const { threads } = await (await call('/api/threads')).json()
check('chats are listed, newest first', threads[0]?.id === b && threads[1]?.id === a, threads[1]?.title)
const history = await detail(a)
check('history is saved', history.messages.length === 4 && history.messages[3].text === second.text)

// Drop the connection part way, then pick the reply up again.
await ask(b, 'List 12 animals, one per line, nothing else.', (event) => event.type === 'start')
const during = await detail(b)
check('a reply in progress is reported', during.pending?.startsWith('List 12'))
const busy = await ask(b, 'And another question')
check('a second question has to wait', busy.status === 409, busy.error)
const resumed = await read(await call(`/api/threads/${b}/stream`))
check('reply continues after a disconnect', resumed.done && resumed.text.trim().split('\n').length >= 10)
check('resumed reply equals the saved one', (await detail(b)).messages.at(-1).text === resumed.text)

const started = performance.now()
const stopped = await ask(b, 'Write a 1000 word story about a lighthouse. Start right away.', async (event, out) => {
  if (event.type === 'text' && out.textEvents === 10) {
    await call('/api/chat/stop', { method: 'POST', body: { threadId: b } })
  }
})
check('stop ends the reply', stopped.done?.stopped === true, `${Math.round((performance.now() - started) / 1000)}s`)
const saved = (await detail(b)).messages.at(-1)
check('the stopped part is kept', saved.role === 'assistant' && saved.text.length > 0 && stopped.text.startsWith(saved.text.slice(0, 20)))

for (const id of [a, b]) await call(`/api/threads/${id}`, { method: 'DELETE' })
const left = (await (await call('/api/threads')).json()).threads.map((thread) => thread.id)
check('deleted chats are gone', !left.includes(a) && !left.includes(b) && (await call(`/api/threads/${a}`)).status === 404)

const logout = await call('/api/logout', { method: 'POST' })
check('logout clears the cookie', /max-age=0/i.test(logout.headers.get('set-cookie') ?? ''))

process.exitCode = failed ? 1 : 0
