// The choice on the account page: Device, Dark or Light. A cookie that all our sites can read carries
// it, 'dark' or 'light'. No cookie, or any other word in it, is Device. theme-head.js reads it first.
import { claims } from './access.js'

const DOMAINS = { production: '521studios.com', staging: 'staging.521studios.com' } // a browser refuses one for localhost
const YEAR = 365 * 24 * 60 * 60
const NEW = 60 // seconds

// The cookie's name has the environment, because staging's sites also receive production's.
function environment() {
  const on = (domain) => `.${window.location.hostname}`.endsWith(`.${domain}`)
  return on(DOMAINS.staging) ? 'staging' : on(DOMAINS.production) ? 'production' : 'local'
}

function chosen() {
  try {
    return document.cookie.match(`(?:^|; )theme-${environment()}=(dark|light)(?:;|$)`)?.[1] ?? 'device'
  } catch {
    return 'device' // cookies are blocked
  }
}

function show() {
  const choice = chosen()
  if (choice === 'device') document.documentElement.removeAttribute('data-theme')
  else document.documentElement.setAttribute('data-theme', choice)
}

// Call it once, as the app starts. A change made in another tab then shows when this one comes to the front.
export function followTheme() {
  document.addEventListener('visibilitychange', show)
  window.addEventListener('focus', show)
}

// For what a sign-in or a renewal just gave: signinSilent().then(takeTheme). It takes oidc-client-ts's user and
// returns it, and never throws. If the ID token's choice isn't the cookie's, it writes the cookie. Then it shows the cookie's.
//
// NEVER give it a stored user, from getUser() or the userLoaded event (which apps also fire for stored ones): that
// token can be older than the choice, and would put the old one back. So one dated over a minute from now is ignored,
// which is a safety net and not a check. Acting as someone else changes nothing: that token isn't an ID token.
export function takeTheme(user) {
  try {
    const { theme, iat, act } = claims(user.id_token)
    const isNew = Math.abs(Date.now() / 1000 - iat) < NEW
    // Only when it differs: Safari keeps a cookie that a script wrote for 7 days at most.
    if (isNew && !act && ['device', 'dark', 'light'].includes(theme) && theme !== chosen()) {
      const env = environment()
      const domain = DOMAINS[env] ? `; Domain=${DOMAINS[env]}` : ''
      document.cookie = `theme-${env}=${theme === 'device' ? '' : theme}; Max-Age=${theme === 'device' ? 0 : YEAR}; Path=/; Secure; SameSite=Lax${domain}`
    }
    // Whatever the token: a sign-in in a hidden frame has auth-service write the cookie behind this page. It shows
    // the cookie, so where cookies are blocked it stays the device's.
    show()
  } catch {
    // a sign-in never fails over a color
  }
  return user
}
