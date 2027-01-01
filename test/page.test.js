import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ClosedNotice, ClosedPage } from '../src/ClosedPage.js'

const on = { onSignIn() {}, onSignUp() {}, onSwitch() {}, onRetry() {} }
const show = (o) => {
  const html = renderToStaticMarkup(h(ClosedPage, { seen: { app: 'party-treasure', state: 'closed' }, ...on, ...o })).replaceAll('&#x27;', "'")
  return { html, heading: html.match(/<h1[^>]*>(.*?)<\/h1>/)?.[1], buttons: [...html.matchAll(/<button[^>]*?(class="access-main")?>(.*?)<\/button>/g)].map((m) => (m[1] ? '*' : '') + m[2]) }
}
const mine = { seen: { app: 'party-treasure', state: 'closed', signedIn: true } }
const me = { ...mine, email: 'ana@example.com' }

for (const [what, o, heading, buttons] of [
  ['signed out', {}, "Party Treasure isn't open yet", ['*Sign in']],
  ['signed in', me, "Party Treasure isn't open to your account yet", ['Use a different account']],
  ["couldn't check", { seen: { app: 'party-treasure', state: 'unknown' } }, "Couldn't check whether Party Treasure is open", ['*Try again']],
  ["couldn't check, signed in", { ...me, seen: { app: 'party-treasure', state: 'unknown' } }, "Couldn't check whether Party Treasure is open", ['*Try again']],
  ['invited, signed out', { invite: 'signed-out' }, "You're invited to Party Treasure", ['*Sign in', 'Create account']],
  ['invited, signed out, before the check is done', { invite: 'signed-out', seen: { app: 'party-treasure', state: 'checking' } }, "You're invited to Party Treasure", ['*Sign in', 'Create account']],
  ['a bad invite', { ...me, invite: 'bad' }, "This invite doesn't work any more", ['Use a different account']],
  ['a refused invite', { ...me, invite: 'refused' }, "Party Treasure can't take new people by invite right now", ['Use a different account']],
  ['a failed invite', { ...me, invite: 'failed' }, "Couldn't let you in just now", ['*Try again']],
  ['couldn\'t check, and no-account looks closed', { needsAccount: true, seen: { app: 'party-treasure', state: 'unknown' } }, "Couldn't check whether Party Treasure is open", ['*Try again']],
  ['needs an account', { needsAccount: true, seen: { app: 'party-treasure', state: 'open' } }, 'Party Treasure needs an account now', ['*Create account', 'Sign in']],
]) {
  test(what, () => {
    const p = show(o)
    assert.equal(p.heading, heading)
    assert.deepEqual(p.buttons, buttons)
  })
}

test('an address is shown only to its owner, and marked so a problem report leaves it out', () => {
  assert.match(show(me).html, /<strong data-report-hide="true">ana@example.com<\/strong>/)
  assert.match(show(mine).html, /You're signed in\./)
})

test("while checking, nothing says it's closed", () => {
  const p = show({ needsAccount: true, seen: { app: 'party-treasure', state: 'checking' } })
  assert.equal(p.heading, undefined)
  assert.doesNotMatch(p.html, /open/)
})

test('a button the app has no handler for is left out', () => {
  assert.deepEqual(show({ invite: 'signed-out', onSignUp: undefined }).buttons, ['*Sign in'])
})

test("the app's own line and its saved-work box are shown", () => {
  const p = show({ ...me, line: "Does your Let's Roll game use Party Treasure?", children: h('section', null, 'Download your work') })
  assert.match(p.html, /Does your Let's Roll game/)
  assert.match(p.html, /<\/div><section>Download your work/)
})

test("the notice over someone's work", () => {
  assert.match(renderToStaticMarkup(h(ClosedNotice, { app: 'monster-lab', unsaved: () => '' })), /role="alert".*Monster Lab has been closed for now.*Copy unsaved text/)
})
