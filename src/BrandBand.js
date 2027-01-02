// The orange bar every app has: the app's name and the app menu on the left, who is signed in on
// the right. It draws what the app tells it. It never signs anyone in or asks anyone anything.
import { createElement as h, useEffect, useRef, useState } from 'react'
import { MARKS } from './marks.js'

// In the order every app lists them: name, tag, and where it is under the sign-in's domain.
const APPS = {
  'lets-roll': ["Let's Roll", null, 'lets-roll'],
  'encounter-builder': ['Encounter Builder', '(Alpha)', 'encounters'],
  'party-treasure': ['Party Treasure', '(Alpha)', 'party-treasure'],
  'monster-lab': ['Monster Lab', '(Alpha)', 'monsterlab'],
  'rules-reference': ['Rules Reference', '(Beta)', 'display.pfsrd2'],
}

const Tag = ({ tag }) => (tag ? h('span', { className: 'h5-tag' }, tag) : null)

export function BrandBand({ app, authority, clientId, seen, user, acting, closed, report, rows, title, onSignIn, onSignOut, children }) {
  const [name, tag] = APPS[app]
  const shown = acting ?? user // whose view this is
  const signedOut = user === null && onSignIn ? h('button', { type: 'button', className: 'h5-signin', onClick: () => onSignIn() }, 'Sign in') : null
  const bar = h('div', { className: 'h5-brand' },
    h(BandMenu, { heading: 'h1', className: 'h5-apps', trigger: [h('img', { key: 'm', className: 'h5-mark', src: MARKS[app], alt: name }), h(Tag, { key: 't', tag })] },
      h(AppRows, { app, authority, clientId, seen, rows, closed, admin: !acting })),
    h('div', { className: 'h5-right' },
      user && shown.email ? h('span', { className: 'h5-email', 'data-report-hide': true }, shown.email) : null,
      user ? report : null,
      children,
      user
        ? h(BandMenu, { className: 'h5-account', label: `Account menu${shown.email ? ` (${shown.email})` : ''}`, trigger: h(AccountPicture, acting ? { email: acting.email } : user) },
          h(AccountRows, { authority, clientId, email: user.email, acting, onSignOut }))
        : signedOut))
  return h('header', { className: 'h5' }, bar, title)
}

// The sign-in's picture (an upload or a Gravatar), or a letter when it's missing or won't load.
export function AccountPicture({ picture, email }) {
  const [failed, setFailed] = useState(null)
  return picture && picture !== failed
    ? h('img', { className: 'h5-pic', src: picture, alt: '', 'data-report-hide': true, onError: () => setFailed(picture) })
    : h('span', { className: 'h5-pic', 'aria-hidden': true }, (email?.trim()[0] ?? '?').toUpperCase())
}

// A button that opens a list. It closes on Escape (focus goes back to the button), a press
// outside, tabbing out, or a pick. heading, such as 'h2', keeps the name a heading. An app's own
// title can use it too.
export function BandMenu({ label, trigger, heading, className = '', children }) {
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  const button = useRef(null)
  useEffect(() => {
    if (!open) return
    const outside = (e) => { if (e.target && !root.current.contains(e.target)) setOpen(false) }
    const left = (e) => { if (e.relatedTarget && !root.current.contains(e.relatedTarget)) setOpen(false) }
    const key = (e) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      button.current.focus()
    }
    const el = root.current
    document.addEventListener('pointerdown', outside)
    el.addEventListener('focusout', left)
    el.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', outside)
      el.removeEventListener('focusout', left)
      el.removeEventListener('keydown', key)
    }
  }, [open])
  const pick = (e) => {
    const picked = e.target.closest('a, button')
    if (!picked) return
    setOpen(false)
    if (picked.tagName === 'BUTTON') button.current.focus()
  }
  const opener = h('button', { ref: button, type: 'button', className: 'h5-open', 'aria-label': label, 'aria-expanded': open, onClick: () => setOpen(!open) },
    trigger, h('span', { className: 'h5-caret', 'aria-hidden': true }, '▼'))
  return h('div', { className: `h5-menu ${className}`.trim(), ref: root },
    heading ? h(heading, null, opener) : opener,
    open ? h('div', { className: 'h5-list', onClick: pick }, children) : null)
}

const accountPage = (authority, clientId) => `${authority}/account?${new URLSearchParams({ client_id: clientId, return_to: window.location.href })}`

// The rows are worked out once, as the menu opens, so none moves under a finger when an answer arrives.
function AppRows({ app, authority, clientId, seen, rows, closed, admin }) {
  const [list] = useState(() => {
    const base = authority?.replace(/\/$/, '')
    const domain = /^https:\/\/auth\.((?:staging\.)?521studios\.com)$/.exec(base)?.[1] // local development has no other apps
    const apps = Object.entries(APPS).map(([id, [name, tag, host]]) => ({ id, name, tag, href: id === app ? '/' : domain && `https://${host}.${domain}`, ...rows?.[id] }))
    return [
      ...apps.filter((a) => a.href && (a.id === app ? !closed : seen.can(a.id))),
      ...(base ? [{ id: 'account', name: 'Your account', href: accountPage(base, clientId), first: true }] : []),
      ...(base && admin && seen.can('admin') ? [{ id: 'admin', name: 'Admin', href: `${base}/admin` }] : []),
    ]
  })
  return h('ul', null, list.map((a) => h('li', { key: a.id, className: a.first ? 'h5-sep' : undefined },
    h('a', { href: a.href, 'aria-current': a.id === app ? 'page' : undefined },
      h('span', { className: 'h5-check', 'aria-hidden': true }, a.id === app ? '✓' : ''),
      h('span', null, a.name, ' ', h(Tag, { tag: a.tag }), a.note ? h('span', { className: 'h5-note' }, a.note) : null)))))
}

function AccountRows({ authority, clientId, email, acting, onSignOut }) {
  const page = authority ? accountPage(authority.replace(/\/$/, ''), clientId) : null
  const links = page ? [['Account settings', page], ['Password and sign-in', `${page}#security`], ['API tokens', `${page}#tokens`]] : []
  return [
    email ? h('p', { key: 'who', className: 'h5-who', 'data-report-hide': true }, email, acting ? h('span', { className: 'h5-note' }, `viewing as ${acting.email || `user ${acting.sub}`}`) : null) : null,
    h('ul', { key: 'rows' },
      links.map(([name, href]) => h('li', { key: name }, h('a', { href }, name))),
      h('li', { className: links.length ? 'h5-sep' : undefined },
        h('button', { type: 'button', onClick: () => onSignOut() }, h('span', null, 'Sign out', h('span', { className: 'h5-note' }, 'of every 521 app in this browser'))))),
  ]
}
