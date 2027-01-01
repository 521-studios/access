import assert from 'node:assert/strict'
import { test } from 'node:test'
import { JSDOM } from 'jsdom'

const { window } = new JSDOM('<title>Monster Lab</title><div id="r"></div>')
Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true })
const { StrictMode, act, createElement: h } = await import('react')
const { createRoot } = await import('react-dom/client')
const { ClosedNotice, ClosedPage } = await import('../src/index.js')

const root = createRoot(document.getElementById('r'))
const draw = (el) => act(() => root.render(h(StrictMode, null, el)))
const text = () => document.getElementById('r').textContent
const pressed = []
const on = Object.fromEntries(['onSignIn', 'onSignUp', 'onSwitch', 'onRetry'].map((k) => [k, () => pressed.push(k)]))
const page = (state, o) => h(ClosedPage, { seen: { app: 'monster-lab', state, signedIn: false }, ...on, ...o })

test('the page takes focus and the tab, moves with its heading, and gives the tab back', async () => {
  await draw(page('closed'))
  assert.equal(document.activeElement.tagName, 'H1')
  assert.equal(document.title, "Monster Lab isn't open yet")
  document.querySelector('button').focus()
  await draw(page('closed', { email: 'late@example.com' }))
  assert.equal(document.activeElement.tagName, 'BUTTON', "drawing the same page again leaves the focus alone")
  await draw(page('unknown'))
  assert.equal(document.activeElement.tagName, 'H1')
  assert.equal(document.title, "Couldn't check whether Monster Lab is open")
  await draw(null)
  assert.equal(document.title, 'Monster Lab')
})

test('each button does its own thing', async () => {
  for (const el of [page('closed', { invite: 'signed-out' }), page('closed', { invite: 'refused' }), page('unknown')]) {
    await draw(el)
    for (const b of document.querySelectorAll('button')) b.click()
  }
  assert.deepEqual(pressed, ['onSignIn', 'onSignUp', 'onSwitch', 'onRetry'])
})

test('the notice says what became of the copy', async () => {
  const clip = []
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async (t) => { if (t === 'refused') throw new Error(); clip.push(t) } } } })
  for (const [text, says] of [['my words', 'Copied.'], [' ', "There's no typed text on this page."], ['refused', "Couldn't copy. Select the text and copy it yourself."]]) {
    await draw(h(ClosedNotice, { app: 'monster-lab', unsaved: () => text }))
    await act(async () => document.querySelector('button').click())
    assert.equal(document.querySelector('[role=status]').textContent, says)
  }
  assert.deepEqual(clip, ['my words'])
})

test('"Checking…" comes only after a second, each time', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (let i = 0; i < 2; i++) {
    await draw(page('checking'))
    act(() => t.mock.timers.tick(999))
    assert.equal(text(), '')
    act(() => t.mock.timers.tick(1))
    assert.equal(document.querySelector('[role=status]').textContent, 'Checking…')
    await draw(page('closed'))
  }
})
