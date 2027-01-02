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

## The shared header

```jsx
import { BrandBand } from '@521studios/access'
import '@521studios/access/header.css'

<BrandBand app="monster-lab" authority={config.authority} clientId={config.clientId} seen={seen}
  user={user && { email, picture: user.profile.picture }} acting={acting} report={<ReportButton … />}
  onSignIn={signIn} onSignOut={signOut} title={<div className="h5-title">…</div>} />
```

It's the orange bar, with the app's name and the app menu, then who is signed in; and under it your own second bar. It never signs anyone in, sends anyone anywhere by itself, or asks a server anything.

- **`user`**: `undefined` until you know, and then nothing shows on the right. `null` is signed out: "Sign in", if you pass `onSignIn`. Otherwise `{ email, picture }`. `picture` is the ID token's, as it is. The first letter shows when it's missing or won't load. An email you don't have yet can come later.
- **`acting`**: `{ sub, email }` while an admin acts as someone. `user` stays the admin. The bar shows the other person; the account menu says both.
- **`seen`**: what `access.check()` gave. The app menu lists the apps this person can see, your own unless it's `closed`, and Admin for admins. Before there's an answer, pass `access.checking`.
- **`closed`**: true while you show the "isn't open yet" page. Your own row goes. It isn't worked out from `seen`, because someone who has the page open when access is taken away keeps it until they reload.
- **`authority`**: the other apps' addresses come from it, so staging links to staging. Without it there's no account page to link to.
- **`rows`**: for a row that should go somewhere of its own: `{ 'lets-roll': { href, note } }`.
- **`report`**: your Report a problem button. It shows only when someone is signed in.
- **`children`**: anything else for the right side, before the account button. They show whoever is there, and before you know who it is.
- **`title`**: your second bar. `header.css` has the classes for it: `h5-title` (and `h5-title--icons` when its actions are only icons on a phone), `h5-chip`, `h5-actions`, `h5-btn`, `h5-main`.
- **`onSignOut`**: your own sign-out. Ask about unsaved work there.

Anything that sticks below the header uses `--h5-bar`, the height of one bar: `56px`, or `48px` on a phone.

Until an app's light colors are done, it puts `:root { color-scheme: dark }` after `header.css`.

The app menu's button is named `Monster Lab (Alpha), switch app`, and the account's `Account menu (ana@example.com)`. Browser tests can find them by those.

The name marks are 521-Design's, in `marks/`. After changing one, run `npm run marks`.

`BandMenu` is the menu it uses, for your own title bar: `<BandMenu heading="h2" label="…" trigger={name}>…</BandMenu>`.

## The shared colors

```js
import '@521studios/access/header.css'
import '@521studios/access/colors.css'
```

One dark and one light set for every app, as names: `var(--card)`, `var(--fg)`, `var(--link)`. `src/colors.css` says what each is for. It needs `header.css`, which picks the set: `data-theme="dark"` or `"light"` on `<html>`, otherwise the device's.

- Use the names, never a hex value.
- The names have no prefix, so look for your own `--link` or `--card` first. Whichever stylesheet comes last wins.
- Until your light colors have 521-Design's PASS, keep `:root { color-scheme: dark }` after both. You then get the dark set.
- Paper is white: when printing, `header.css` picks the light set for every app.

## Device, dark or light

People choose it once, on their account page. A cookie carries the choice to every app. An app follows it like this:

1. **Wait for 521-Design's PASS on your light colors.** Until then the app is dark whatever anyone chose: keep `:root { color-scheme: dark }` after `header.css`, and do none of the steps below.
2. **Before anything is drawn.** In each Vite config:
   ```js
   import { themeHead } from '@521studios/access/theme-head'
   export default defineConfig({ plugins: [react(), themeHead] })
   ```
   It writes a small script at the top of `<head>`, which sets `data-theme` on `<html>`. A page without Vite puts `THEME_SCRIPT`, from the same file, in a `<script>` before any stylesheet, exactly as it is. There's nothing to set: it knows production, staging and local development by the address.
3. **Colors.** Import `header.css`, and take out your own `color-scheme` on `:root`. Write a color of your own as `light-dark(…, …)`. `@media (prefers-color-scheme)` sees only the device, never the choice.
4. **Once, as the app starts:** `followTheme()`, from `@521studios/access`, as is `takeTheme` below. A change made in another tab then shows when this one comes to the front.
5. **Each time auth-service gives a new ID token,** hand over the user that call gave:
   ```js
   userManager.signinSilent().then(takeTheme)
   userManager.signinRedirectCallback().then(takeTheme)
   ```
   It returns the user, and never throws. This is how a browser that was already signed in learns of a change made elsewhere. Never give it a stored user, from `getUser()` or the `userLoaded` event: that token can be older than the choice. While acting as someone else, leave it out.

**On lets-roll.org** the cookie is `theme-local`, for that address only, and auth-service can't reach it. An app there removes it when someone signs out.

**Content security policy:** the script is the same in every app and environment, so allow it by its hash. Add this to `script-src`. It changes only when the script does, and a test checks it:

```
'sha256-6lG5nhT+8Z2Bj/v96EOEigfoA9BQ2rBKzMaoTXiB0Ec='
```
