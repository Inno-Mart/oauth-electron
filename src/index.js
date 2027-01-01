// Sign in with Inno-ID for Electron. Runs in the main process.
import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { Core, InnoIdError, parseQuery } from './core.js'

export { DEFAULT_ISSUER, InnoIdError } from './core.js'

const crypto = {
  random: (n) => randomBytes(n).toString('base64url'),
  sha256: (text) => createHash('sha256').update(text).digest('base64url'),
}

const PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Inno-ID</title><style>body{font:16px system-ui;display:grid;place-items:center;min-height:90vh;color-scheme:light dark}</style>
<p>Вернитесь в приложение, эту вкладку можно закрыть.`

export class InnoId {
  #core
  #path
  #timeout
  #open
  #page
  #cancel = null

  constructor(config) {
    this.#core = new Core(config, crypto)
    this.#path = config.callbackPath || '/callback'
    if (!this.#path.startsWith('/')) throw new InnoIdError('invalid_config', 'callbackPath must start with /')
    this.#timeout = config.timeout || 5 * 60_000
    this.#open = config.openUrl || openInBrowser
    this.#page = config.donePage || PAGE
  }

  /**
   * Opens Inno-ID in the person's browser and waits for them to come back to
   * http://127.0.0.1:<free port>/callback (RFC 8252). A new call cancels the previous one.
   */
  async signIn(options = {}) {
    this.cancel()
    let resolve, reject
    const callback = new Promise((a, b) => ([resolve, reject] = [a, b]))
    callback.catch(() => {})
    const cancel = () => reject(new InnoIdError('cancelled', 'sign-in was cancelled'))
    this.#cancel = cancel

    let state = null
    const server = createServer((req, res) => {
      const url = req.url || ''
      const ours = req.method === 'GET' && url.split('?')[0] === this.#path && state !== null && parseQuery(url).state === state
      // Someone else's request must not end the sign-in.
      if (!ours) return void res.writeHead(404, { Connection: 'close' }).end()
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', Connection: 'close',
      }).end(this.#page)
      resolve(url)
    })
    server.once('error', (e) => reject(new InnoIdError('no_local_port', e.message)))
    const timer = setTimeout(() => reject(new InnoIdError('timeout', 'nobody finished the sign-in')), this.#timeout)
    try {
      await Promise.race([new Promise((ready) => server.listen(0, '127.0.0.1', ready)), callback])
      const redirectUri = `http://127.0.0.1:${server.address().port}${this.#path}`
      const { url, pending } = await this.#core.begin(redirectUri, options)
      state = pending.state
      await Promise.race([this.#open(url), callback])
      return await this.#core.finish(await callback, pending)
    } finally {
      clearTimeout(timer)
      server.close()
      if (this.#cancel === cancel) this.#cancel = null
    }
  }

  /** Stops waiting for the browser: signIn() fails with the code "cancelled". */
  cancel() {
    this.#cancel?.()
    this.#cancel = null
  }

  refresh(refreshToken) { return this.#core.refresh(refreshToken) }
  userInfo(accessToken) { return this.#core.userInfo(accessToken) }
  revoke(token) { return this.#core.revoke(token) }
}

async function openInBrowser(url) {
  const { shell } = await import('electron')
  await shell.openExternal(url)
}
