// What someone can see. Signed in, it's the `apps` list in their access token. Signed out,
// it's <authority>/apps.json, what's open to everyone. This only decides what a page shows:
// each app's API checks the token itself.

const DAY = 24 * 60 * 60 * 1000
const KEY = '521.access.public'
const RENEWING = 15_000 // longer than an app waits for a redirect while it holds its refresh lock
const isList = (v) => Array.isArray(v) && v.every((n) => typeof n === 'string')

// The list in a token, [] if it has none, or null if it can't be read.
function listIn(token) {
  try {
    const body = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    if (body.apps === undefined) return []
    return isList(body.apps) ? body.apps : null
  } catch {
    return null
  }
}

const answer = (app, state, list, signedIn = false) => {
  const names = new Set(list)
  // A name is an app, or a feature as 'app/feature', which counts only while its app does.
  return { app, state, signedIn, can: (name) => names.has(name) && names.has(name.split('/')[0]) }
}

export function createAccess({ app, authority, fetch = (...a) => globalThis.fetch(...a), storage, now = Date.now }) {
  const store = () => storage ?? globalThis.localStorage // reading it can throw, so only inside a try

  // What's open to everyone, or null if nobody can say.
  async function publicList() {
    try {
      const res = await fetch(`${authority}/apps.json`, { credentials: 'omit', signal: AbortSignal.timeout(8000) })
      const { apps } = res.status === 200 ? await res.json() : {}
      if (!isList(apps)) throw new Error(`apps.json answered ${res.status}`)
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
      const list = listIn(token)
      if (list?.includes(app)) return answer(app, 'open', list, true)
      let renewed = refresh ? null : list
      let timer
      try {
        if (refresh) renewed = listIn(await Promise.race([refresh(), new Promise((_, no) => { timer = setTimeout(no, RENEWING) })]))
      } catch {
        // can't tell
      }
      clearTimeout(timer)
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
