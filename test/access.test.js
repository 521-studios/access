import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAccess, isNotOpen } from '../src/access.js'

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const token = (body) => `${b64({ alg: 'RS256' })}.${b64(body)}.sig`
const memory = () => {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }
}
const says = (status, body) => async () => ({ status, json: async () => body })
const make = (o) => createAccess({ app: 'monster-lab', authority: 'https://auth.test', storage: memory(), fetch: () => assert.fail('asked for apps.json'), ...o })
const open = { apps: ['monster-lab', 'rules-reference', 'account'] }

test('signed in, the list in the token decides, with no request', async () => {
  const seen = await make().check({ token: token({ name: 'Zoë', apps: ['monster-lab', 'monster-lab/community', 'party-treasure/trades'] }), refresh: () => assert.fail('renewed') })
  assert.equal(seen.state, 'open')
  assert.equal(seen.can('monster-lab'), true)
  assert.equal(seen.can('monster-lab/community'), true)
  assert.equal(seen.can('monster-lab/scratch'), false)
  assert.equal(seen.can('party-treasure/trades'), false, 'a feature counts only while its app does')
})

test('signed in without the app, the token is renewed once before saying closed', async () => {
  let n = 0
  const check = (next) => make().check({ token: token({ apps: ['account'] }), refresh: async () => (n++, next) })
  assert.equal((await check(token({ apps: ['monster-lab'] }))).state, 'open')
  const closed = await check(token({ apps: ['party-treasure'] }))
  assert.equal(closed.state, 'closed')
  assert.equal(closed.can('party-treasure'), true, 'the menu follows the new list')
  assert.equal(n, 2)
  assert.equal((await check(token({}))).state, 'closed', 'no list at all is an empty one')
})

test('signed in, a renewal that fails is unknown, and the menu keeps the old list', async () => {
  for (const refresh of [async () => { throw new Error('offline') }, async () => null, async () => 'not a token', async () => token({ apps: 'monster-lab' })]) {
    const seen = await make().check({ token: token({ apps: ['party-treasure'] }), refresh })
    assert.equal(seen.state, 'unknown')
    assert.equal(seen.can('party-treasure'), true)
  }
})

test('signed in with no way to renew, the token alone decides', async () => {
  assert.equal((await make().check({ token: token({ apps: ['account'] }) })).state, 'closed')
  assert.equal((await make().check({ token: 'not a token' })).state, 'unknown')
})

test("a renewal that makes the app check again doesn't loop", async () => {
  let n = 0
  const states = []
  const a = make()
  const again = []
  const check = (t) => a.check({ token: t, refresh }).then((s) => states.push(s.state))
  async function refresh() {
    const next = token({ sub: '1', apps: [], iat: ++n })
    again.push(check(next)) // the app's "user changed" event, before this resolves
    return next
  }
  await check(token({ sub: '1', apps: [] }))
  await Promise.all(again)
  await check(token({ sub: '1', apps: [], iat: n }))
  assert.equal(n, 1)
  assert.deepEqual(states, ['closed', 'closed', 'closed'])
})

test("two people in turn never get each other's answer", async () => {
  const a = make()
  let land
  const first = a.check({ token: token({ sub: '1', apps: [] }), refresh: () => new Promise((r) => { land = r }) })
  const second = a.check({ token: token({ sub: '2', apps: [] }), refresh: async () => token({ sub: '2', apps: [], iat: 1 }) })
  assert.equal((await second).state, 'closed')
  land(token({ sub: '2', apps: ['monster-lab'] }))
  assert.equal((await first).state, 'unknown')
})

test("one person's late renewal leaves the other's alone", async () => {
  const a = make()
  const land = {}
  let n = 0
  const check = (sub) => a.check({ token: token({ sub, apps: [] }), refresh: () => new Promise((r) => { n++; land[sub] = r }) })
  const one = check('1')
  const two = check('2')
  await new Promise(setImmediate)
  land[1](token({ sub: '1', apps: [], iat: 1 }))
  await one
  const again = check('2')
  land[2](token({ sub: '2', apps: ['monster-lab'] }))
  assert.equal((await two).state, 'open')
  assert.equal((await again).state, 'open')
  assert.equal(n, 2)
})

test('a renewal that lands too late still isn\'t repeated', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const a = make()
  const next = token({ sub: '1', apps: [], iat: 1 })
  let land
  const late = a.check({ token: token({ sub: '1', apps: [] }), refresh: () => new Promise((r) => { land = r }) })
  await new Promise(setImmediate)
  t.mock.timers.tick(15_000)
  assert.equal((await late).state, 'unknown')
  land(next)
  await new Promise(setImmediate)
  assert.equal((await a.check({ token: next, refresh: () => assert.fail('renewed again') })).state, 'closed')
})

test('after a renewal fails, the next check tries again', async () => {
  const a = make()
  const t = token({ sub: '1', apps: [] })
  assert.equal((await a.check({ token: t, refresh: async () => { throw new Error('offline') } })).state, 'unknown')
  assert.equal((await a.check({ token: t, refresh: async () => token({ sub: '1', apps: ['monster-lab'] }) })).state, 'open')
})

test('a renewal that hands back the old token failed, unless that token is brand new', async () => {
  const at = 1_000_000
  const check = (iat) => {
    const t = token({ sub: '1', apps: [], iat })
    return make({ now: () => at * 1000 }).check({ token: t, refresh: async () => t })
  }
  assert.equal((await check(at - 60)).state, 'unknown')
  assert.equal((await check(at - 10)).state, 'unknown')
  assert.equal((await check(at - 9)).state, 'closed')
  assert.equal((await check(at + 60)).state, 'unknown', 'a clock that is behind')
})

test('a file that never comes is unknown', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const seen = make({ fetch: () => new Promise(() => {}) }).check()
  t.mock.timers.tick(8000)
  assert.equal((await seen).state, 'unknown')
})

test('a renewal that never ends is unknown', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const a = make()
  const seen = a.check({ token: token({ apps: [] }), refresh: () => new Promise(() => {}) })
  let done = false
  seen.then(() => { done = true })
  t.mock.timers.tick(14_999)
  await new Promise(setImmediate)
  assert.equal(done, false)
  t.mock.timers.tick(1)
  assert.equal((await seen).state, 'unknown')
  assert.equal((await a.check({ token: token({ apps: [] }), refresh: async () => token(open) })).state, 'open', 'and trying again starts afresh')
})

test('seen says whether someone is signed in', async () => {
  assert.equal((await make().check({ token: token(open) })).signedIn, true)
  assert.equal((await make().check({ token: token({ apps: [] }) })).signedIn, true)
  assert.equal((await make({ fetch: says(200, open) }).check()).signedIn, false)
})

test('signed out, apps.json decides', async () => {
  let asked
  const a = make({ fetch: async (url, o) => ((asked = [url, o.credentials]), says(200, open)()) })
  const seen = await a.check()
  assert.deepEqual(asked, ['https://auth.test/apps.json', 'omit'])
  assert.equal(seen.state, 'open')
  assert.equal(seen.can('rules-reference'), true)
  assert.equal(seen.can('lets-roll'), false)
  assert.equal((await make({ fetch: says(200, { apps: [] }) }).check()).state, 'closed')
})

test('signed out, anything but a good 200 is unknown, never closed', async () => {
  const bad = [says(429, { apps: [] }), says(503, { apps: [] }), says(404, { apps: [] }), says(204, { apps: [] }), says(200, {}), says(200, { apps: 'x' }), says(200, { apps: ['monster-lab', 1] }), async () => ({ status: 200, json: async () => { throw new SyntaxError() } }), async () => { throw new TypeError('offline') }]
  for (const fetch of bad) {
    const seen = await make({ fetch }).check()
    assert.equal(seen.state, 'unknown')
    assert.equal(seen.can('monster-lab'), false)
  }
})

test('signed out, the last answer stands in for under a day, for the same sign-in service', async () => {
  const storage = memory()
  let at = 1_000_000_000_000
  let fetch = says(200, open)
  const o = { storage, now: () => at, fetch: (...a) => fetch(...a) }
  const a = make(o)
  await a.check()
  fetch = says(503)
  at += 24 * 3600 * 1000 - 1
  assert.equal((await a.check()).state, 'open')
  assert.equal((await make({ ...o, authority: 'https://other.test' }).check()).state, 'unknown')
  at += 1
  assert.equal((await a.check()).state, 'unknown')
  at -= 48 * 3600 * 1000
  assert.equal((await a.check()).state, 'unknown', 'an answer from the future')
})

test('a browser that stores nothing still works', async () => {
  const no = () => { throw new Error('denied') }
  const storage = { getItem: no, setItem: no }
  assert.equal((await make({ storage, fetch: says(200, open) }).check()).state, 'open')
  assert.equal((await make({ storage, fetch: says(503) }).check()).state, 'unknown')
})

test('before the first check nothing shows as open', () => {
  const { checking } = make()
  assert.equal(checking.state, 'checking')
  assert.equal(checking.can('monster-lab'), false)
})

test('openToAll says yes, no, or nobody knows', async () => {
  assert.equal(await make({ fetch: says(200, open) }).openToAll(), true)
  assert.equal(await make({ fetch: says(200, { apps: ['account'] }) }).openToAll(), false)
  assert.equal(await make({ fetch: says(503) }).openToAll(), null)
})

test('isNotOpen knows our refusal from any other 403', () => {
  assert.equal(isNotOpen(403, { error: 'not_open', app: 'monster-lab' }), true)
  assert.equal(isNotOpen(403, { error: 'forbidden' }), false)
  assert.equal(isNotOpen(403, null), false)
  assert.equal(isNotOpen(500, { error: 'not_open' }), false)
})
