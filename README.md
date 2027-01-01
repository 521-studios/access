# @521studios/access

What a person can see in the 521 Studios apps, and the "isn't open yet" page. For React 18 or later. No build step.

```
npm install 'git+https://github.com/521-studios/access.git#<commit>'
```

```jsx
import { createAccess, ClosedPage } from '@521studios/access'
import '@521studios/access/style.css'

const access = createAccess({ app: 'monster-lab', authority: config.authority }) // once, outside any component

const sub = user?.profile.sub
const [answer, setAnswer] = useState({})
const [tries, setTries] = useState(0)
const seen = answer.seen && answer.sub === sub ? answer.seen : access.checking // never someone else's
useEffect(() => {
  if (user === undefined) return // still finding out who is signed in
  let alive = true
  access.check({ token: user?.access_token, refresh }).then((s) => alive && setAnswer({ sub, seen: s }))
  return () => { alive = false } // a late answer is for another token
}, [user, tries])

if (seen.state !== 'open' && !wasOpen)
  return <ClosedPage seen={seen} email={email} onSignIn={login} onSwitch={switchAccount} onRetry={() => { setAnswer({}); setTries(tries + 1) }} />
```

`wasOpen` is yours, kept for each `sub`: once this person has seen the app open, don't swap their page for this one, because it may hold unsaved work. Your API's refusal tells them instead (`isNotOpen`, below).

**`access.check({ token, refresh })`** never throws. Leave `token` out when nobody is signed in.
- `refresh` must really renew, under your cross-tab lock (a refresh token works once), and resolve to the new access token. If it fails, it should reject. Getting the old token back counts as failed too, and so does taking over 15 seconds.
- It's called only when the app isn't in the list, because the list may have changed since. It's safe to check again on every token change: a token that a renewal just gave isn't renewed again.
- Leave `refresh` out while acting as someone. The token alone decides then.
- After an accepted invite, renew first, then check the new token.

**`seen`**
- `seen.state` is `checking`, `open`, `closed` or `unknown`. Unknown is never closed: the page says it couldn't check. If a check of your own fails after this one, pass `seen={{ ...seen, state: 'unknown' }}`.
- `seen.can(name)` is for menus, links and features. A name is an app (`party-treasure`, `account`, `admin`) or a feature (`monster-lab/community`). A feature counts only while its app does. It answers false until something is known, for your own app too, so always show that one yourself, and "Your account".
- `seen.signedIn` says whether the answer is for someone signed in.

**`access.openToAll()`** resolves to true, false, or null when nobody can say. It's for the line beside an invite, and works signed in too.

**`isNotOpen(status, body)`** knows your own API's `403 {"error": "not_open"}`. Show `<ClosedNotice app="monster-lab" unsaved={() => text} />` above the person's work then. Its button copies that text and says whether it worked.

**`<ClosedPage>`** goes under your own band. While `seen.state` is `checking` it's empty, and says "Checking…" after a second. It also takes:
- `onSignUp`, for Create account. A button whose handler is missing isn't shown.
- `invite`: `signed-out` when they aren't signed in. `bad`, `refused` or `failed` only for someone signed in whom `check` says doesn't have the app. Someone who has it sees your app's own message.
- `needsAccount`: using the app without an account is closed. It counts only while `seen.state` is `open`, so show the page for that case too.
- `line`: one more line under the others.
- `children`: a box beside it, for work saved in this browser.

`onSwitch` starts a sign-in with `prompt=login`. Without that, the same account comes straight back.

This decides only what a page shows. Each API checks the token itself.

`npm test` runs the tests.
