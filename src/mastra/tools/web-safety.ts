/**
 * Keeps the web tools on the public internet.
 *
 * The model chooses which addresses to open, and a web page it reads can ask it to open others. Without
 * this check, a page could make it read this PC's own services (the Mastra API on port 4111 has no login,
 * and holds every chat) or devices on the home network, then send what it found to another site.
 */
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

/** True for loopback, private, link-local, carrier-grade NAT, multicast and other non-public IPs. */
export function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number)
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19))
    )
  }
  const v6 = ip.toLowerCase().replace(/^\[|\]$/g, '')
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v6)
  if (mapped) return isPrivateIp(mapped[1])
  return v6 === '::' || v6 === '::1' || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || v6.startsWith('ff')
}

const BLOCKED_NAMES = /(^|\.)(localhost|local|internal|lan|home\.arpa)$/i

/** Recently checked host names, so a page with 100 images does not do 100 DNS lookups. */
const checked = new Map<string, { ok: boolean; until: number }>()

async function isPublicHost(hostname: string): Promise<boolean> {
  const host = hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '')
  if (isIP(host)) return !isPrivateIp(host)
  if (!host.includes('.') || BLOCKED_NAMES.test(host)) return false
  const cached = checked.get(host)
  if (cached && cached.until > Date.now()) return cached.ok
  let ok: boolean
  try {
    // A public name can still point at 127.0.0.1, so check every address it resolves to.
    const addresses = await lookup(host, { all: true })
    ok = addresses.length > 0 && addresses.every((a) => !isPrivateIp(a.address))
  } catch {
    ok = false
  }
  if (checked.size > 1000) checked.clear()
  checked.set(host, { ok, until: Date.now() + 60_000 })
  return ok
}

/** Returns why `url` may not be opened, or undefined when it is a public http(s) address. */
export async function blockedReason(url: string): Promise<string | undefined> {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return 'Not a valid address.'
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return 'Only http and https addresses can be opened.'
  if (parsed.username || parsed.password) return 'Addresses with a user name or password are not allowed.'
  if (!(await isPublicHost(parsed.hostname))) return 'Only public internet addresses can be opened, not this computer or the local network.'
  return undefined
}
