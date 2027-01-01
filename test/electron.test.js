import assert from 'node:assert/strict'
import { test } from 'node:test'
import { InnoId } from '../src/index.js'
import { fakeId } from './fake-id.js'

const code = (c) => (e) => e.name === 'InnoIdError' && e.code === c

test('signs in through the browser and a loopback address', async (t) => {
  const id = await fakeId()
  t.after(id.close)
  let asked
  const app = new InnoId({
    clientId: 'my-app', issuer: id.issuer + '/', scopes: ['openid', 'offline_access'],
    openUrl: async (url) => {
      const { q, back } = id.authorize(url)
      asked = q
      const other = new URL(back)
      assert.equal(other.hostname, '127.0.0.1')
      // Strangers are turned away and do not end the sign-in.
      assert.equal((await fetch(other.origin + '/callback?code=evil&state=evil')).status, 404)
      assert.equal((await fetch(other.origin + '/')).status, 404)
      const page = await fetch(back)
      assert.equal(page.status, 200)
      assert.match(await page.text(), /Inno-ID/)
    },
  })
  const s = await app.signIn({ prompt: 'select_account', locale: 'uz' })
  assert.equal(s.user.id, 'u1')
  assert.equal(s.user.name, 'Öktam Şerzod')
  assert.equal(s.refreshToken, 'rt')
  assert.ok(s.expiresAt > Date.now() + 800_000)
  assert.equal(asked.get('scope'), 'openid offline_access')
  assert.equal(asked.get('code_challenge_method'), 'S256')
  assert.equal(asked.get('prompt'), 'select_account')
  assert.equal(id.seen.forms[0].client_id, 'my-app')
  assert.ok(!('client_secret' in id.seen.forms[0]))

  assert.equal((await app.refresh('rt')).accessToken, 'at')
  await assert.rejects(app.refresh('old'), code('invalid_grant'))
  assert.equal((await app.userInfo('at')).phone, '+998')
  await assert.rejects(app.userInfo('bad'), code('http_401'))
  await app.revoke('rt')
  assert.equal(id.seen.forms.at(-1).token, 'rt')
})

test('a refusal, a cancel, a new sign-in and a timeout end the wait', async (t) => {
  const id = await fakeId()
  t.after(id.close)
  const make = (openUrl, more) => new InnoId({ clientId: 'my-app', issuer: id.issuer, openUrl, ...more })
  const refused = make(async (url) => {
    const q = new URL(url).searchParams
    await fetch(`${q.get('redirect_uri')}?error=access_denied&state=${q.get('state')}`)
  })
  await assert.rejects(refused.signIn(), code('access_denied'))

  const app = make(() => {})
  const first = app.signIn()
  const second = app.signIn()
  await assert.rejects(first, code('cancelled'))
  app.cancel()
  await assert.rejects(second, code('cancelled'))
  await assert.rejects(make(() => {}, { timeout: 50 }).signIn(), code('timeout'))
  await assert.rejects(make(() => { throw new Error('no browser') }).signIn(), /no browser/)
})

for (const [name, claims] of Object.entries({
  issuer: { iss: 'https://evil.test' }, audience: { aud: 'other' }, nonce: { nonce: 'x' }, expiry: { exp: 1 }, subject: { sub: '' },
})) {
  test(`refuses an ID token with a wrong ${name}`, async (t) => {
    const id = await fakeId(() => claims)
    t.after(id.close)
    const app = new InnoId({ clientId: 'my-app', issuer: id.issuer, openUrl: (url) => void fetch(id.authorize(url).back) })
    await assert.rejects(app.signIn(), code('invalid_id_token'))
  })
}
