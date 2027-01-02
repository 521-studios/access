import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { JSDOM } from 'jsdom'
import { followTheme, takeTheme } from '../src/index.js'
import { THEME_SCRIPT, themeHead } from '../src/theme-head.js'

const ML = 'https://monsterlab.521studios.com/'
const STAGING = 'https://monsterlab.staging.521studios.com/'
const LOCAL = 'https://localhost:5175/'
const file = (f) => readFileSync(new URL(f, import.meta.url), 'utf8')

// A page at url, drawn with these cookies. wrote has every cookie written after that.
function page(url, ...cookies) {
  const dom = new JSDOM('', { url, runScripts: 'outside-only' })
  const { window } = dom
  for (const c of cookies) window.document.cookie = c
  const real = Object.getOwnPropertyDescriptor(window.Document.prototype, 'cookie')
  const wrote = []
  Object.defineProperty(window.document, 'cookie', { configurable: true, get: () => real.get.call(window.document), set: (c) => { wrote.push(c); real.set.call(window.document, c) } })
  Object.assign(globalThis, { window, document: window.document })
  return { window, wrote, head: () => window.eval(THEME_SCRIPT), jar: () => dom.cookieJar }
}
const theme = () => document.documentElement.getAttribute('data-theme')
const block = (how) => Object.defineProperty(document, 'cookie', { configurable: true, ...how })
const user = (o) => ({ id_token: `x.${Buffer.from(JSON.stringify({ sub: '1', iat: Math.floor(Date.now() / 1000), ...o })).toString('base64url')}.x` })

const reads = [
  [ML, ['theme-production=dark'], 'dark'],
  [ML, ['a=1', 'theme-production=light', 'z=2'], 'light'],
  [ML, [], null],
  [ML, ['theme-production=blue'], null],
  [ML, ['theme-production=darker'], null],
  [ML, ['theme-production=Dark'], null],
  [ML, ['theme-production='], null],
  [ML, ['my-theme-production=dark'], null],
  [ML, ['theme-staging=dark', 'theme-local=dark'], null],
  ['https://521studios.com/', ['theme-production=dark'], 'dark'],
  [STAGING, ['theme-production=dark; Domain=521studios.com', 'theme-staging=light'], 'light'],
  [STAGING, ['theme-production=dark; Domain=521studios.com'], null],
  ['https://notstaging.521studios.com/', ['theme-production=dark', 'theme-staging=light'], 'dark'],
  [LOCAL, ['theme-local=dark'], 'dark'],
  ['https://not521studios.com/', ['theme-production=dark', 'theme-local=light'], 'light'],
]

test('the lines in <head> and the re-read take the same cookie, and only the two words', () => {
  for (const [url, cookies, want] of reads) {
    const { head, window } = page(url, ...cookies)
    head()
    assert.equal(theme(), want, `head: ${url} ${cookies}`)
    followTheme()
    document.documentElement.setAttribute('data-theme', 'old')
    window.dispatchEvent(new window.Event('focus'))
    assert.equal(theme(), want, `focus: ${url} ${cookies}`)
  }
})

test('a change in another tab shows when this one comes to the front, and Device at once', () => {
  const { window, head } = page(ML)
  head()
  followTheme()
  const front = { focus: () => window.dispatchEvent(new window.Event('focus')), visibilitychange: () => document.dispatchEvent(new window.Event('visibilitychange')) }
  for (const [name, come] of Object.entries(front)) {
    document.cookie = 'theme-production=dark'
    come()
    assert.equal(theme(), 'dark', name)
    document.cookie = 'theme-production=; Max-Age=0'
    come()
    assert.equal(document.documentElement.hasAttribute('data-theme'), false, name)
  }
})

test("a new ID token's choice is written only when it differs", () => {
  const { wrote } = page(ML, 'theme-production=dark; Domain=521studios.com')
  const same = user({ theme: 'dark' })
  assert.equal(takeTheme(same), same)
  assert.deepEqual(wrote, [])
  takeTheme(user({ theme: 'light' }))
  assert.equal(theme(), 'light')
  takeTheme(user({ theme: 'device' }))
  assert.equal(document.documentElement.hasAttribute('data-theme'), false)
  assert.equal(document.cookie, '', "gone, and not a second one beside auth-service's")
  takeTheme(user({ theme: 'device' }))
  assert.equal(wrote.length, 2)
})

test('a choice that auth-service already put in the cookie shows at once, and is not written again', () => {
  for (const [before, now] of [['light', 'dark'], ['dark', 'device']]) {
    const { head, wrote } = page(ML, `theme-production=${before}`)
    head()
    document.cookie = now === 'device' ? 'theme-production=; Max-Age=0' : `theme-production=${now}` // as the hidden frame's answer does
    takeTheme(user({ theme: now }))
    assert.equal(theme(), now === 'device' ? null : now)
    assert.equal(wrote.length, 1)
  }
})

test('the cookie shows even when this computer has the wrong time, so the token looks old', () => {
  const { head, wrote } = page(ML, 'theme-production=light')
  head()
  document.cookie = 'theme-production=dark' // the hidden frame's answer
  takeTheme(user({ theme: 'dark', iat: Math.floor(Date.now() / 1000) - 3600 }))
  assert.equal(theme(), 'dark')
  assert.equal(wrote.length, 1)
})

test("the cookie it writes is the design's", () => {
  for (const [url, name, domain] of [[ML, 'production', '521studios.com'], [STAGING, 'staging', 'staging.521studios.com'], [LOCAL, 'local', null]]) {
    const { jar } = page(url)
    takeTheme(user({ theme: 'dark' }))
    const [c, ...more] = jar().toJSON().cookies
    assert.equal(more.length, 0)
    assert.deepEqual([c.key, c.value, c.maxAge, c.path, c.secure, c.sameSite, !!c.httpOnly], [`theme-${name}`, 'dark', 31536000, '/', true, 'lax', false])
    assert.deepEqual([c.domain, !!c.hostOnly], domain ? [domain, false] : ['localhost', true])
    assert.equal(theme(), 'dark')
  }
})

test('an old token, an acting one, another word or no user changes nothing, and comes back as it was', () => {
  const { wrote } = page(ML, 'theme-production=dark')
  const now = Math.floor(Date.now() / 1000)
  const noId = { access_token: user({ theme: 'light' }).id_token }
  for (const u of [user({ theme: 'light', iat: now - 61 }), user({ theme: 'light', iat: undefined }), user({ theme: 'light', act: { sub: '2' } }), user({ theme: 'blue' }), user({}), noId, { id_token: 'junk' }, null, undefined]) assert.equal(takeTheme(u), u)
  assert.deepEqual(wrote, [])
})

test("with cookies blocked it's the device's setting, and nothing throws", () => {
  const no = () => { throw new Error('SecurityError') }
  for (const how of [{ get: no, set: no }, { get: () => '', set: () => {} }]) {
    const { head, window } = page(ML)
    block(how)
    head()
    followTheme()
    takeTheme(user({ theme: 'dark' }))
    window.dispatchEvent(new window.Event('focus'))
    assert.equal(theme(), null)
  }
})

test('the README has the hash for a content security policy', () => {
  const hash = `'sha256-${createHash('sha256').update(THEME_SCRIPT).digest('base64')}'`
  assert.ok(file('../README.md').includes(hash), hash)
})

test('the Vite plugin puts the script first in <head>', () => {
  assert.deepEqual(themeHead.transformIndexHtml(), [{ tag: 'script', children: THEME_SCRIPT, injectTo: 'head-prepend' }])
})

test('header.css: the choice decides, then the device; an app can stay dark; paper is light', () => {
  const css = file('../src/header.css')
  const scheme = (print, own, choice) => {
    const { window } = new JSDOM(`<html${choice ? ` data-theme="${choice}"` : ''}><style>${print ? css.replace('@media print', '@media all') : css}${own}</style></html>`)
    return window.getComputedStyle(window.document.documentElement).getPropertyValue('color-scheme')
  }
  assert.equal(scheme(false, ''), 'light dark')
  assert.equal(scheme(false, '', 'dark'), 'dark')
  assert.equal(scheme(false, '', 'light'), 'light')
  assert.equal(scheme(false, '', 'blue'), 'light dark')
  const dark = ':root { color-scheme: dark }'
  assert.equal(scheme(false, dark), 'dark')
  for (const [own, choice] of [['', 'dark'], ['', undefined], [dark, undefined]]) assert.equal(scheme(true, own, choice), 'light')
})
