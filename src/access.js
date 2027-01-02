// What someone can see. Signed in, it's the `apps` list in their access token. Signed out,
// it's <authority>/apps.json, what's open to everyone. This only decides what a page shows:
// each app's API checks the token itself.

const DAY = 24 * 60 * 60 * 1000
const KEY = '521.access.public'
const FRESH = 10 // seconds: a token this new has today's list, and the apps don't renew one under 5 s old
const RENEWING = 15_000 // longer than an app waits for a redirect while it holds its refresh lock
const isList = (v) => Array.isArray(v) && v.every((n) => typeof n === 'string')

export const claims = (token) => JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))

// Whose token it is, when it was made, and their list: [] if it has none, null if it can't be read.
function read(token) {
  try {
    const { sub, iat, apps = [] } = claims(token)
    return { sub, iat, list: isList(apps) ? apps : null }
  } catch {
    return { list: null }
  }
}

// What p gives, or a failure after ms.
async function within(ms, p) {
  let timer
  try {
    return await Promise.race([p, new Promise((_, no) => { timer = setTimeout(no, ms, new Error('took too long')) })])
  } finally {
    clearTimeout(timer)
  }
}

const answer = (app, state, list, signedIn = false) => {
  const names = new Set(list)
  // A name is an app, or a feature as 'app/feature', which counts only while its app does.
  return { app, state, signedIn, can: (name) => names.has(name) && names.has(name.split('/')[0]) }
}

export function createAccess({ app, authority, fetch = (...a) => globalThis.fetch(...a), storage, now = Date.now }) {
  const store = () => storage ?? globalThis.localStorage // reading it can throw, so only inside a try

  // An app checks again whenever its token changes, and a renewal changes it. So checks for one
  // person share a renewal, and the token it gave isn't renewed again.
  let renewal = null // { sub, from, token }, token a promise
  let renewedTo = null
  async function renew(sub, from, refresh) {
    if (!renewal || renewal.sub !== sub) {
      renewal = { sub, from, token: Promise.resolve().then(refresh) }
      renewal.token.then((t) => { if (t !== from) renewedTo = t }, () => {}) // also when it's too late for this check
    }
    const mine = renewal
    try {
      const token = await within(RENEWING, mine.token)
      if (token === mine.from) return null // the apps' own renewals keep the old one when they fail
      const next = read(token)
      return next.sub === sub ? next.list : null // someone else signed in meanwhile
    } catch {
      return null
    } finally {
      if (renewal === mine) renewal = null
    }
  }

  // What's open to everyone, or null if nobody can say.
  async function publicList() {
    try {
      const apps = await within(8000, fetch(`${authority}/apps.json`, { credentials: 'omit' }).then(async (res) => (res.status === 200 ? (await res.json()).apps : null)))
      if (!isList(apps)) throw new Error('no list')
      try {
        store().setItem(KEY, JSON.stringify({ authority, apps, at: now() }))
      } catch {
        // no storage: there's just no last answer to fall back on
      }
      return apps
    } catch {
      try {
        const last = JSON.parse(store().getItem(KEY))
        const age = now() - last.at
        return last.authority === authority && age >= 0 && age < DAY && isList(last.apps) ? last.apps : null
      } catch {
        return null
      }
    }
  }

  return {
    // To show until the first check is done: nothing is known to be open yet.
    checking: answer(app, 'checking', []),

    // Never throws. Signed out: no token. refresh renews the token and resolves to the new one.
    // It's used once, when the app isn't in the list, because the list may have changed since.
    // Without it, the token's own list is the answer (acting as someone: that token isn't renewed).
    async check({ token, refresh } = {}) {
      if (!token) {
        const list = await publicList()
        return answer(app, !list ? 'unknown' : list.includes(app) ? 'open' : 'closed', list ?? [])
      }
      const { sub, iat, list } = read(token)
      if (list?.includes(app)) return answer(app, 'open', list, true)
      const current = !refresh || token === renewedTo || Math.abs(now() / 1000 - iat) < FRESH
      const renewed = current ? list : await renew(sub, token, refresh)
      return answer(app, !renewed ? 'unknown' : renewed.includes(app) ? 'open' : 'closed', renewed ?? list ?? [], true)
    },

    // Whether this app is open to everyone: true, false, or null if nobody can say. For the
    // line beside an invite.
    async openToAll() {
      const list = await publicList()
      return list && list.includes(app)
    },
  }
}

// Whether an app's own API refused because this person can't see the app.
export const isNotOpen = (status, body) => status === 403 && body?.error === 'not_open'
