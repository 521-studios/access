import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { JSDOM } from 'jsdom'

const { window } = new JSDOM('<div id="r"></div><button id="out">out</button>', { url: 'https://monsterlab.521studios.com/?creature=7' })
Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true })
const { StrictMode, act, createElement: h } = await import('react')
const { createRoot } = await import('react-dom/client')
const { BrandBand } = await import('../src/index.js')

let root = createRoot(document.getElementById('r'))
afterEach(async () => { await act(() => root.unmount()); root = createRoot(document.getElementById('r')) })
const $ = (s) => document.querySelector(s)
const has = (...names) => ({ can: (n) => names.includes(n) })
const all = has('lets-roll', 'encounter-builder', 'party-treasure', 'monster-lab', 'rules-reference', 'account')
const did = []
const draw = (o) => act(() => root.render(h(StrictMode, null, h(BrandBand, { app: 'monster-lab', authority: 'https://auth.521studios.com', clientId: 'ml', seen: all, onSignIn: () => did.push('in'), onSignOut: () => did.push('out'), ...o }))))
const press = (el) => act(() => el.click())
const rows = () => [...document.querySelectorAll('.h5-list li')].map((l) => l.textContent.trim())
const ana = { email: 'ana@example.com', picture: 'https://auth.521studios.com/avatars/1.png' }

test('the name is a heading, and the app menu lists what this person can see', async () => {
  await draw({ seen: has('lets-roll', 'rules-reference') })
  assert.equal($('h1 img').alt, 'Monster Lab')
  assert.match($('h1 img').src, /^data:image\/svg/)
  assert.equal($('h1').textContent, '(Alpha)▼')
  assert.equal($('.h5-list'), null)
  await press($('.h5-apps button'))
  assert.deepEqual(rows(), ["Let's Roll", '✓Monster Lab (Alpha)', 'Rules Reference (Beta)', 'Your account'])
  assert.deepEqual([...document.querySelectorAll('.h5-list a')].map((a) => a.getAttribute('href')), ['https://lets-roll.521studios.com', '/', 'https://display.pfsrd2.521studios.com', 'https://auth.521studios.com/account?client_id=ml&return_to=https%3A%2F%2Fmonsterlab.521studios.com%2F%3Fcreature%3D7'])
  assert.equal($('[aria-current=page]').textContent, '✓Monster Lab (Alpha)')
})

test('staging links to staging; an app can send a row somewhere of its own, with a note', async () => {
  await draw({ authority: 'https://auth.staging.521studios.com/', rows: { 'lets-roll': { href: 'https://lr/games/4', note: 'Vaults' } } })
  await press($('.h5-apps button'))
  assert.deepEqual([...document.querySelectorAll('.h5-list a')].slice(0, 3).map((a) => a.getAttribute('href')), ['https://lr/games/4', 'https://encounters.staging.521studios.com', 'https://party-treasure.staging.521studios.com'])
  assert.equal(rows()[0], "Let's Roll Vaults")
})

test('a sign-in service that is not ours has no other apps to offer', async () => {
  await draw({ authority: 'http://localhost:9000' })
  await press($('.h5-apps button'))
  assert.deepEqual(rows(), ['✓Monster Lab (Alpha)', 'Your account'])
})

test('Admin is for admins, and not while acting as someone', async () => {
  const seen = has('admin')
  await draw({ seen })
  await press($('.h5-apps button'))
  assert.equal(rows().at(-1), 'Admin')
  await act(() => root.render(null))
  await draw({ seen, user: ana, acting: { sub: '2', email: 'bo@example.com' } })
  await press($('.h5-apps button'))
  assert.equal(rows().at(-1), 'Your account')
})

test('an open menu keeps its rows when the answer changes', async () => {
  await draw({ seen: has() })
  await press($('.h5-apps button'))
  await draw({ seen: all })
  assert.equal(rows().length, 2)
})

test("who is signed in: nothing until it's known, Sign in, or the account", async () => {
  const report = h('button', { id: 'report' }, 'Report')
  await draw({ user: undefined, report })
  assert.equal($('.h5-right').textContent, '')
  await draw({ user: null, report })
  assert.equal($('.h5-right').textContent, 'Sign in')
  await press($('.h5-signin'))
  await draw({ user: null, onSignIn: undefined })
  assert.equal($('.h5-signin'), null)
  await draw({ user: ana, report })
  assert.ok($('#report'))
  assert.equal($('.h5-email').textContent, 'ana@example.com')
  assert.equal($('.h5-account button').getAttribute('aria-label'), 'Account menu (ana@example.com)')
  await press($('.h5-account button'))
  assert.deepEqual(rows(), ['Account settings', 'Password and sign-in', 'API tokens', 'Sign outof every 521 app in this browser'])
  await press([...document.querySelectorAll('.h5-list button')].at(-1))
  assert.deepEqual(did, ['in', 'out'])
  assert.equal($('.h5-list'), null)
})

test('the picture, then a letter if it fails, then a new picture', async () => {
  await draw({ user: ana })
  assert.equal($('img.h5-pic').getAttribute('src'), ana.picture)
  await act(() => $('img.h5-pic').dispatchEvent(new window.Event('error')))
  assert.equal($('.h5-pic').innerHTML, 'A')
  await draw({ user: { ...ana, picture: 'https://auth.521studios.com/avatars/2.png' } })
  assert.ok($('img.h5-pic'))
  await draw({ user: { email: null } })
  assert.equal($('.h5-pic').textContent, '?')
})

test("acting as someone shows their letter, not the admin's picture, and says who", async () => {
  await draw({ user: ana, acting: { sub: '2', email: 'bo@example.com' } })
  assert.equal($('.h5-pic').innerHTML, 'B')
  assert.equal($('.h5-email').textContent, 'bo@example.com')
  assert.equal($('.h5-account button').getAttribute('aria-label'), 'Account menu (bo@example.com)')
  await press($('.h5-account button'))
  assert.equal($('.h5-who').textContent, 'ana@example.comviewing as bo@example.com')
  await draw({ user: ana, acting: { sub: '2', email: null } })
  assert.equal($('.h5-pic').innerHTML, '?')
  assert.equal($('.h5-email'), null, 'never the admin in their place')
  assert.match($('.h5-who').textContent, /viewing as user 2$/)
})

test('everything that shows an address or a face is left out of a problem report', async () => {
  await draw({ user: ana })
  await press($('.h5-account button'))
  for (const s of ['.h5-email', 'img.h5-pic', '.h5-who']) assert.ok($(s).hasAttribute('data-report-hide'), s)
})

test('a menu closes on Escape, a press outside and tabbing out', async () => {
  await draw({ user: ana })
  const button = $('.h5-account button')
  const open = async () => { await press(button); assert.ok($('.h5-list')) }
  await open()
  await act(() => $('.h5-list a').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  assert.equal($('.h5-list'), null)
  assert.equal(document.activeElement, button)
  await open()
  await act(() => $('.h5-list a').dispatchEvent(new window.Event('pointerdown', { bubbles: true })))
  assert.ok($('.h5-list'))
  await act(() => $('#out').dispatchEvent(new window.Event('pointerdown', { bubbles: true })))
  assert.equal($('.h5-list'), null)
  await open()
  await act(() => { $('.h5-list a').focus(); $('#out').focus() })
  assert.equal($('.h5-list'), null)
})

test("the app's own second bar goes under the first, in the same header", async () => {
  await draw({ title: h('div', { className: 'h5-title' }, 'Ghoul') })
  assert.equal($('header.h5').lastElementChild.textContent, 'Ghoul')
})

test('src/marks.js is what marks.mjs writes', async () => {
  const { readFileSync } = await import('node:fs')
  const { marks } = await import('../marks.mjs')
  assert.equal(readFileSync(new URL('../src/marks.js', import.meta.url), 'utf8'), marks())
})

test('a closed app is not in its own menu, even if the person could see it when they came', async () => {
  await draw({ closed: true, seen: has('monster-lab', 'rules-reference') })
  await press($('.h5-apps button'))
  assert.ok(!rows().some((t) => t.includes('Monster Lab')), rows().join())
  assert.ok(rows().some((t) => t.includes('Rules Reference')))
  assert.equal($('.h5-check')?.textContent ?? '', '')
})

test('an open menu stays open while focus moves inside it, and Escape closes it wherever focus is', async () => {
  await draw()
  await press($('.h5-apps button'))
  const [first, second] = document.querySelectorAll('.h5-list a')
  await act(() => first.focus())
  await act(() => second.focus())
  assert.ok($('.h5-list'))
  await act(() => second.blur())
  await act(() => document.body.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  assert.equal($('.h5-list'), null)
})

test("the menu says who is being viewed even when the admin's own email isn't there yet", async () => {
  await draw({ user: {}, acting: { sub: '7' } })
  await press($('.h5-account button'))
  assert.equal($('.h5-who').textContent, 'viewing as user 7')
})

test("the app menu's button says which app this is and what it does", async () => {
  await draw()
  assert.equal($('.h5-apps button').getAttribute('aria-label'), 'Monster Lab (Alpha), switch app')
  await draw({ app: 'lets-roll' })
  assert.equal($('.h5-apps button').getAttribute('aria-label'), "Let's Roll, switch app")
})

test('every file the package offers is there', async () => {
  const { existsSync, readFileSync } = await import('node:fs')
  const root = new URL('../', import.meta.url)
  for (const f of Object.values(JSON.parse(readFileSync(new URL('package.json', root))).exports)) assert.ok(existsSync(new URL(f, root)), f)
})
