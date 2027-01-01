# @521studios/access

What a person can see in the 521 Studios apps, and the "isn't open yet" page. For React 18 or later. No build step.

```
npm install 'git+https://github.com/521-studios/access.git#<commit>'
```

```jsx
import { createAccess, ClosedPage } from '@521studios/access'
import '@521studios/access/style.css'

const access = createAccess({ app: 'monster-lab', authority: config.authority })

const [seen, setSeen] = useState(access.checking)
// Once you know who is signed in, and again when that changes:
access.check({ token, refresh }).then(setSeen) // signed out: access.check()

if (seen.state !== 'open')
  return <ClosedPage seen={seen} email={email} onSignIn={login} onSwitch={switchAccount} onRetry={recheck} />
```

- **`check`** never throws. `token` is the access token. `refresh` renews it and resolves to the new one: it's called once, when the app isn't in the list, because the list may have changed since. Leave it out while acting as someone: the token alone decides then. A renewal that takes over 15 seconds counts as failed.
- **`seen.state`** is `checking`, `open`, `closed` or `unknown`. Unknown is never closed: the page says it couldn't check. If a check of your own fails after this one, pass `seen={{ ...seen, state: 'unknown' }}`.
- **`seen.can(name)`** is for menus, links and features. A name is an app (`party-treasure`, `account`, `admin`) or a feature (`monster-lab/community`). A feature counts only while its app does. It answers false until something is known.
- **`openToAll()`** resolves to true, false, or null when nobody can say. It's for the line beside an invite, and works signed in too.
- **`isNotOpen(status, body)`** knows your own API's `403 {"error": "not_open"}`. Show `<ClosedNotice app onCopy />` above the person's work then, and don't replace their page.

`<ClosedPage>` goes under your own band. While `seen.state` is `checking` it's empty, and says "Checking…" after a second. It also takes:

- `onSignUp`, for Create account. A button whose handler is missing isn't shown.
- `invite`: `signed-out`, `bad`, `refused` or `failed`. An invite comes before the closed page, so handle it before `check`.
- `needsAccount`: the app is open, but using it without an account isn't.
- `line`: one more line under the others.
- `children`: a box beside it, for work saved in this browser.

`onSwitch` starts a sign-in with `prompt=login`. Without that, the same account comes straight back.

This decides only what a page shows. Each API checks the token itself.

`npm test` runs the tests.
