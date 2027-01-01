// The pages a person gets in place of an app that isn't open to them. Words and looks are
// 521-design's (page/admin-app/SPEC.md, section 1). They go under the app's own band.
import { createElement as h, useEffect, useRef, useState } from 'react'

const NAMES = {
  'encounter-builder': 'Encounter Builder',
  'party-treasure': 'Party Treasure',
  'monster-lab': 'Monster Lab',
  'rules-reference': 'Rules reference',
}

const as = (email) => (email ? ["You're signed in as ", h('strong', { key: 'e', 'data-report-hide': true }, email)] : ["You're signed in"])

// heading, lines, buttons. The first button is filled, except "Use a different account".
function page({ name, seen, email, invite, needsAccount }) {
  const other = ['switch']
  if (invite === 'signed-out') return [`You're invited to ${name}`, ['Sign in to accept. Your invite lets you in.', 'New here? Create your account, then open this link again.'], ['signIn', 'signUp']]
  if (invite === 'failed') return ["Couldn't let you in just now", ['Your invite is still good.'], ['retry']]
  if (invite === 'refused') return [`${name} can't take new people by invite right now`, ['Tell the person who invited you.', [...as(email), '.']], other]
  if (invite === 'bad') return ["This invite doesn't work any more", ['Ask the person who sent it for a new link.', [...as(email), `, and ${name} isn't open to your account yet.`]], other]
  if (needsAccount && seen.state === 'open') return [`${name} needs an account now`, ['Sign in, or create an account, to go on.'], ['signUp', 'signIn']]
  if (seen.state === 'unknown') return [`Couldn't check whether ${name} is open`, ['This is a problem at our end or with your connection.'], ['retry']]
  if (seen.signedIn) return [`${name} isn't open to your account yet`, [[...as(email), '.'], 'If someone invited you, open the link they sent you.'], other]
  return [`${name} isn't open yet`, ['Already have access? Sign in.'], ['signIn']]
}

const LABELS = { signIn: 'Sign in', signUp: 'Create account', switch: 'Use a different account', retry: 'Try again' }

export function ClosedPage({ seen, email, invite, needsAccount, line, onSignIn, onSignUp, onSwitch, onRetry, children }) {
  const checking = seen.state === 'checking' && !invite
  const [slow, setSlow] = useState(false)
  const heading = useRef(null)
  const name = NAMES[seen.app] ?? seen.app
  const [title, lines, buttons] = checking ? [null, [], []] : page({ name, seen, email, invite, needsAccount })

  useEffect(() => {
    if (!checking) return setSlow(false)
    const t = setTimeout(() => setSlow(true), 1000)
    return () => clearTimeout(t)
  }, [checking])
  useEffect(() => {
    if (!title) return
    const before = document.title
    document.title = title
    heading.current.focus()
    return () => { document.title = before }
  }, [title])

  if (checking) return h('main', { className: 'access-closed' }, h('p', { role: 'status' }, slow ? 'Checking…' : ''))
  const press = { signIn: onSignIn, signUp: onSignUp, switch: onSwitch, retry: onRetry }
  return h('main', { className: 'access-closed' },
    h('div', null,
      h('h1', { ref: heading, tabIndex: -1 }, title),
      lines.map((l, i) => h('p', { key: i }, l)),
      line ? h('p', null, line) : null,
      h('div', { className: 'access-buttons' },
        buttons.filter((b) => press[b]).map((b, i) => h('button', { key: b, type: 'button', className: i === 0 && b !== 'switch' ? 'access-main' : undefined, onClick: () => press[b]() }, LABELS[b])))),
    children)
}

const COPIED = { yes: 'Copied.', none: "There's no typed text on this page.", no: "Couldn't copy. Select the text and copy it yourself." }

// Above someone's work, when their app closes while they're in it. unsaved gives the text that isn't saved.
export function ClosedNotice({ app, unsaved }) {
  const [copied, setCopied] = useState(null)
  const copy = async () => {
    setCopied(null)
    try {
      const text = unsaved()
      if (text.trim()) await navigator.clipboard.writeText(text)
      setCopied(text.trim() ? 'yes' : 'none')
    } catch {
      setCopied('no')
    }
  }
  return h('div', { role: 'alert', className: 'access-notice' },
    h('strong', null, `${NAMES[app] ?? app} has been closed for now, so your last change wasn't saved.`),
    h('p', null, "It's still on this page. Copy it before you leave or reload, or it's lost."),
    h('button', { type: 'button', onClick: copy }, 'Copy unsaved text'),
    h('p', { role: 'status' }, COPIED[copied]))
}
