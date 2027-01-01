import { createContext, useEffect, useRef, useState, useContext, type ReactNode } from 'react'
import {
  Check,
  CircleUserRound,
  Cloud,
  CloudOff,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
  Laptop,
  ShieldCheck,
} from 'lucide-react'
import { Dialog } from './Chrome'
import { preference } from './platform'
import { accountService, validService, providerUrl } from '../core/service'
import {
  cloudSettings,
  reconcile,
  settings,
  same,
  type CloudSettings,
  type Preferences,
} from '../core/preferences'
import './account.css'

type Identity = { id: string; label: string }
type LocalProfile = Identity & Preferences
type Conflict = { remote: CloudSettings }
const available = validService(accountService)
const api = () => import('./account-api')
const explain = (e: unknown) => (e instanceof Error ? e.message : 'Try again when you are connected.')
function defaults(): Preferences {
  const font = Number(preference('nexus.font'))
  return {
    dark: preference('theme') !== 'light',
    reduced: preference('motion') === 'reduced',
    font: Number.isInteger(font) && font >= 12 && font <= 22 ? font : 14,
  }
}
function profiles(): LocalProfile[] {
  try {
    const list = JSON.parse(preference('nexus.profiles') || '[]')
    return list.filter(
      (p: LocalProfile) => typeof p.id === 'string' && typeof p.label === 'string' && settings(p),
    )
  } catch {
    return []
  }
}
function persist(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {}
}
function useSettings() {
  const [list, setList] = useState(profiles)
  const [selected, select] = useState(() => preference('nexus.active-profile') || '')
  const active = list.find((p) => p.id === selected)
  const [guest, setGuest] = useState(defaults)
  const current = active ? settings(active) : guest
  const [user, update] = useState<Identity | null>(null)
  const [base, setBase] = useState<CloudSettings>()
  const [conflict, conflicted] = useState<Conflict>()
  const [error, fail] = useState('')
  const [syncing, working] = useState(false)
  const [tick, refresh] = useState(0)
  const generation = useRef(0)
  const owner = useRef('')
  const selectedNow = useRef(selected)
  selectedNow.current = selected
  const latest = useRef(current)
  latest.current = current
  const syncKey = 'nexus.sync.' + user?.id
  function change(value: Partial<Preferences>) {
    const next = settings({ ...current, ...value })
    if (active) setList((ls) => ls.map((p) => (p.id === active.id ? { ...p, ...next } : p)))
    else setGuest(next)
  }
  function stop() {
    generation.current++
    setBase(undefined)
    conflicted(undefined)
    working(false)
    fail('')
    if (user) persist(syncKey, null)
  }
  function switchLocal(id: string) {
    stop()
    select(id)
  }
  useEffect(() => {
    persist('theme', guest.dark ? 'dark' : 'light')
    persist('motion', guest.reduced ? 'reduced' : 'full')
    persist('nexus.font', String(guest.font))
  }, [guest])
  useEffect(() => {
    if (list.length) persist('nexus.profiles', JSON.stringify(list))
    else persist('nexus.profiles', null)
    persist('nexus.active-profile', active?.id || null)
  }, [list, active?.id])
  useEffect(() => {
    if (!available) return
    let alive = true,
      unsubscribe: (() => void) | undefined
    api()
      .then((client) => {
        if (!alive) return
        unsubscribe = client.watchAccount((identity) => {
          if (!alive || (identity?.id ?? '') === owner.current) return
          generation.current++
          if (owner.current) persist('nexus.sync.' + owner.current, null)
          owner.current = identity?.id ?? ''
          update(identity)
          setBase(undefined)
          conflicted(undefined)
          working(false)
          fail('')
          if (identity) {
            try {
              const stored = JSON.parse(preference('nexus.sync.' + identity.id) || 'null')
              if (stored && stored.profile === selectedNow.current) setBase(cloudSettings(stored))
            } catch {}
          }
        })
      })
      .catch(() => fail('Unable to load account services.'))
    return () => {
      alive = false
      unsubscribe?.()
    }
  }, [])
  async function sync(choice?: 'device' | 'cloud' | 'remove') {
    if (!user || syncing) return
    const token = ++generation.current
    working(true)
    fail('')
    try {
      const client = await api()
      if (token !== generation.current) return
      const remote = await client.fetchSettings(user.id)
      if (token !== generation.current) return
      if (choice === 'remove') {
        if (remote && (remote.revision !== base?.revision || !same(remote, base)))
          throw Error('Remote settings changed. Sync again before removing.')
        if (remote) await client.clearSettings(user.id, remote)
        if (token === generation.current) stop()
        return
      }
      const decision =
        choice &&
        conflict &&
        remote?.revision === conflict.remote.revision &&
        same(remote, conflict.remote)
          ? choice === 'device'
            ? 'push'
            : 'pull'
          : reconcile(current, remote, base)
      if (decision === 'deleted') {
        stop()
        fail('The cloud copy was removed. Sync is off on this device.')
        return
      }
      if (decision === 'choose' && remote) {
        conflicted({ remote })
        return
      }
      const saved = decision === 'push' ? await client.pushSettings(user.id, current, remote) : remote
      if (!saved || token !== generation.current) return
      // A local edit made during a slow request still belongs to this device.
      if (!same(current, latest.current)) {
        if (decision === 'pull') {
          conflicted({ remote: saved })
          return
        }
        refresh((n) => n + 1)
      }
      if (decision === 'pull') change(saved)
      conflicted(undefined)
      setBase(saved)
      persist(syncKey, JSON.stringify({ ...saved, profile: active?.id || '' }))
    } catch (e) {
      if (token === generation.current) fail(explain(e))
    } finally {
      if (token === generation.current) working(false)
    }
  }
  useEffect(() => {
    if (!base || !user || conflict) return
    const timer = setTimeout(() => void sync(), 750)
    return () => clearTimeout(timer)
  }, [!!base, user?.id, current.dark, current.reduced, current.font, tick, !!conflict])
  useEffect(() => {
    if (!base) return
    const wake = () => refresh((n) => n + 1)
    window.addEventListener('online', wake)
    window.addEventListener('focus', wake)
    return () => {
      window.removeEventListener('online', wake)
      window.removeEventListener('focus', wake)
    }
  }, [!!base])
  return {
    current,
    change,
    active,
    user,
    base,
    conflict,
    sync,
    error,
    syncing,
    stop,
    list,
    switchLocal,
    add: (label: string) => {
      const id = crypto.randomUUID()
      setList((ls) => [...ls, { id, label, ...current }])
      switchLocal(id)
    },
    remove: () => {
      if (active) setList((ls) => ls.filter((p) => p.id !== active.id))
      switchLocal('')
    },
  }
}
const Context = createContext<ReturnType<typeof useSettings> | null>(null)
export function AccountProvider({ children }: { children: ReactNode }) {
  const value = useSettings()
  return <Context.Provider value={value}>{children}</Context.Provider>
}
export function useAccount() {
  return useContext(Context)!
}
export function AccountButton({ show, full = false }: { show: () => void; full?: boolean }) {
  const { user, active, base, conflict, error } = useAccount()
  const label = user?.label || active?.label
  return (
    <button
      title="Accounts and profiles"
      aria-label="Accounts and profiles"
      className={'account-switch' + (full ? ' result' : '')}
      onClick={show}
    >
      {label ? (
        <span className="account-monogram">{Array.from(label)[0]?.toUpperCase()}</span>
      ) : (
        <CircleUserRound size={20} />
      )}
      {full && <span>{label || 'Accounts and profiles'}</span>}
      {(base || conflict || error) && <i className={conflict || error ? 'attention' : ''} />}
    </button>
  )
}
const describe = (p: Preferences) =>
  [p.dark ? 'Dark' : 'Light', p.font + ' px', p.reduced ? 'Reduced motion' : 'Full motion'].join(' · ')
export function AccountDialog({ close }: { close: () => void }) {
  const {
    current,
    change,
    user,
    list,
    active,
    add,
    remove,
    switchLocal,
    base,
    stop,
    sync,
    conflict,
    syncing,
    error,
  } = useAccount()
  const [stage, go] = useState<'main' | 'signin' | 'register' | 'new' | 'remove' | 'clear' | 'github'>(
    'main',
  )
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [message, note] = useState('')
  const [busy, loading] = useState(false)
  const label = user?.label || active?.label
  const start = (s: typeof stage) => {
    note('')
    setPassword('')
    go(s)
  }
  const run = async (task: () => Promise<void>) => {
    loading(true)
    note('')
    try {
      await task()
    } catch (e) {
      note(explain(e))
    } finally {
      loading(false)
    }
  }
  const [github, enableGithub] = useState(false)
  const [code, setCode] = useState('')
  useEffect(() => {
    if (stage !== 'signin' || !available) return
    let live = true
    api()
      .then((client) => client.hasGithub())
      .then((on) => {
        if (live) enableGithub(on)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [stage])
  useEffect(() => {
    if (stage !== 'github' || window.studio || !('BroadcastChannel' in window)) return
    let listening = true
    const channel = new BroadcastChannel('nexus.github.sign-in')
    channel.onmessage = (e) => {
      if (typeof e.data?.code !== 'string') return
      void run(async () => {
        await (await api()).finishGithub(e.data.code)
        if (!listening) return
        channel.postMessage('signed-in')
        start('main')
      })
    }
    return () => {
      listening = false
      channel.close()
    }
  }, [stage])
  function githubLogin() {
    const popup = window.studio ? null : window.open('about:blank', '_blank')
    if (popup) popup.opener = null
    void run(async () => {
      try {
        const challenge = await (await api()).startGithub()
        if (window.studio?.github) await window.studio.github(challenge)
        else if (popup) popup.location.replace(providerUrl(challenge))
        else throw Error('Allow pop-ups to open GitHub sign-in.')
        setCode('')
        start('github')
      } catch (e) {
        popup?.close()
        throw e
      }
    })
  }
  const register = stage === 'register'
  return (
    <Dialog title="Accounts and profiles" close={close}>
      <div className="account-panel">
        {stage === 'github' ? (
          <form
            className="creation"
            onSubmit={(e) => {
              e.preventDefault()
              void run(async () => {
                await (await api()).finishGithub(code.trim())
                setCode('')
                start('main')
              })
            }}
          >
            <h3>Finish signing in with GitHub</h3>
            <p className="note">
              Continue in your browser. If sign-in doesn't finish automatically, paste the one-time code
              from the Nexus Studio page here.
            </p>
            <label>
              Sign-in code
              <input
                autoComplete="off"
                spellCheck={false}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
            <footer>
              <button type="button" onClick={() => start('signin')}>
                Back
              </button>
              <button className="primary" disabled={busy || !code}>
                Continue
              </button>
            </footer>
          </form>
        ) : stage === 'signin' || register ? (
          <form
            className="creation"
            onSubmit={(e) => {
              e.preventDefault()
              void run(async () => {
                const ok = await (await api()).signIn(email.trim(), password, register)
                setPassword('')
                if (ok) start('main')
                else {
                  start('signin')
                  note('Check your email to confirm the account before signing in.')
                }
              })
            }}
          >
            <h3>{register ? 'Create a Nexus account' : 'Sign in to Nexus'}</h3>
            {!register && github && (
              <button type="button" className="result" disabled={busy} onClick={githubLogin}>
                Continue with GitHub
              </button>
            )}
            <label>
              Email
              <input
                autoFocus
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              Password
              <input
                required
                type="password"
                minLength={register ? 10 : 1}
                autoComplete={register ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <p className="note">
              {register ? 'Use at least 10 characters. ' : ''}Supabase handles sign-in. Settings Sync is
              optional.
            </p>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? 'Connecting…' : register ? 'Create account' : 'Sign in'}
            </button>
            <button
              type="button"
              className="result"
              disabled={busy}
              onClick={() => start(register ? 'signin' : 'register')}
            >
              {register ? 'Use an existing account' : 'Create a Nexus account'}
            </button>
          </form>
        ) : stage === 'new' ? (
          <form
            className="creation"
            onSubmit={(e) => {
              e.preventDefault()
              if (
                name.trim().toLowerCase() === 'default' ||
                list.some((p) => p.label.toLowerCase() === name.trim().toLowerCase())
              )
                return note('That profile already exists.')
              if (name.trim()) {
                add(name.trim())
                start('main')
              }
            }}
          >
            <label>
              Profile name
              <input
                autoFocus
                value={name}
                required
                maxLength={36}
                placeholder="Work"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <p className="note">
              Starts with your current editor settings. Profiles share local projects on this device.
            </p>
            <footer>
              <button type="button" onClick={() => start('main')}>
                Cancel
              </button>
              <button className="primary" disabled={!name.trim()}>
                Create profile
              </button>
            </footer>
          </form>
        ) : stage === 'remove' || stage === 'clear' ? (
          <>
            <p className="note">
              {stage === 'clear'
                ? 'Remove synced settings from the cloud and turn sync off? Settings on this device stay in place.'
                : 'Remove ' +
                  active?.label +
                  ' and its local preferences? Projects and cloud settings stay in place.'}
            </p>
            <footer>
              <button onClick={() => start('main')}>Cancel</button>
              <button
                className="danger"
                onClick={() => {
                  if (stage === 'clear') void sync('remove')
                  else remove()
                  start('main')
                }}
              >
                Remove
              </button>
            </footer>
          </>
        ) : (
          <>
            <div className="account-identity">
              {label ? (
                <span className="account-monogram">{Array.from(label)[0]?.toUpperCase()}</span>
              ) : (
                <CircleUserRound size={35} />
              )}
              <div>
                <strong>{label || 'Guest'}</strong>
                <small>
                  {user ? (active?.label || 'Default') + ' · Signed in' : 'Local profile · This device'}
                </small>
              </div>
              {available && !user && (
                <button className="primary" onClick={() => start('signin')}>
                  Sign in
                </button>
              )}
              {user && (
                <button
                  title="Sign out"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await (await api()).signOut()
                    })
                  }
                >
                  <LogOut size={18} />
                  Sign out
                </button>
              )}
            </div>
            {user && (
              <section>
                <h4>
                  <Cloud size={15} />
                  Settings Sync
                </h4>
                <p className="note">
                  Sync theme, font size and motion for the current profile. Project names, files and
                  layouts stay on this device.
                </p>
                {conflict ? (
                  <>
                    <p>Settings differ. Choose which version to keep on both devices.</p>
                    <button className="result" disabled={syncing} onClick={() => void sync('device')}>
                      <Laptop size={17} />
                      Use this device <small>{describe(current)}</small>
                    </button>
                    <button className="result" disabled={syncing} onClick={() => void sync('cloud')}>
                      <Cloud size={17} />
                      Use cloud <small>{describe(conflict.remote)}</small>
                    </button>
                  </>
                ) : (
                  <button
                    className={'result ' + (base ? '' : 'accent')}
                    disabled={syncing}
                    onClick={() => void sync()}
                  >
                    <RefreshCw size={16} />
                    {syncing ? 'Syncing…' : base ? 'Sync now' : 'Turn on Settings Sync'}
                  </button>
                )}
                {(base || conflict) && (
                  <button className="result" onClick={stop}>
                    <CloudOff size={16} />
                    {base ? 'Turn off sync' : 'Cancel sync'}
                  </button>
                )}
                {base && (
                  <button className="result" disabled={syncing} onClick={() => start('clear')}>
                    <Trash2 size={16} />
                    Remove cloud settings
                  </button>
                )}
              </section>
            )}
            <section>
              <h4>Appearance</h4>
              <div className="profile-control">
                Theme
                <div>
                  {['Dark', 'Light'].map((t, i) => (
                    <button
                      disabled={syncing}
                      key={t}
                      aria-pressed={current.dark === (i === 0)}
                      onClick={() => change({ dark: i === 0 })}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div className="profile-control">
                Code size
                <div>
                  <button
                    disabled={syncing || current.font <= 12}
                    aria-label="Decrease code size"
                    onClick={() => change({ font: current.font - 1 })}
                  >
                    −
                  </button>
                  <span>{current.font} px</span>
                  <button
                    disabled={syncing || current.font >= 22}
                    aria-label="Increase code size"
                    onClick={() => change({ font: current.font + 1 })}
                  >
                    +
                  </button>
                </div>
              </div>
              <label className="profile-control">
                Reduce motion
                <input
                  type="checkbox"
                  disabled={syncing}
                  checked={current.reduced}
                  onChange={(e) => change({ reduced: e.target.checked })}
                />
              </label>
            </section>
            <section>
              <h4>
                <Laptop size={15} />
                Profiles on this device
              </h4>
              <button
                className="result"
                onClick={() => {
                  if (active) switchLocal('')
                }}
              >
                Default{!active && <Check size={16} />}
              </button>
              {list.map((p) => (
                <button
                  className="result"
                  key={p.id}
                  onClick={() => {
                    if (p.id !== active?.id) switchLocal(p.id)
                  }}
                >
                  {p.label}
                  {p.id === active?.id && <Check size={16} />}
                </button>
              ))}
              <button
                className="result accent"
                onClick={() => {
                  setName('')
                  start('new')
                }}
              >
                <Plus size={16} />
                New profile
              </button>
              {active && (
                <button className="result" onClick={() => start('remove')}>
                  <Trash2 size={16} />
                  Remove profile
                </button>
              )}
              <p className="note">
                {available
                  ? 'Switching profiles turns off sync on this device.'
                  : 'Cloud sign-in is not configured for this build.'}
              </p>
            </section>
          </>
        )}
        {(message || error) && (
          <p role="status" className="note error">
            {message || error}
          </p>
        )}
        <div className="account-privacy">
          <ShieldCheck size={16} />
          Code stays on this device
        </div>
      </div>
    </Dialog>
  )
}
