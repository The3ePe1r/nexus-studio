import { AuthClient } from '@supabase/auth-js'
import { accountCallback, accountService, validService } from '../core/service'
import { type CloudSettings, type Preferences, cloudSettings, settings } from '../core/preferences'
const { origin, publishableKey } = accountService
if (!validService(accountService)) throw Error('Account service unavailable.')
const auth = new AuthClient({
  url: origin + '/auth/v1',
  headers: { apikey: publishableKey, Authorization: 'Bearer ' + publishableKey },
  flowType: 'pkce',
  storageKey: 'nexus.auth.v1',
  detectSessionInUrl: false,
  persistSession: true,
  autoRefreshToken: true,
})
export function watchAccount(update: (user: { id: string; label: string } | null) => void) {
  const { data } = auth.onAuthStateChange((_event, session) => {
    const user = session?.user
    update(user ? { id: user.id, label: user.email || 'Nexus account' } : null)
  })
  return () => data.subscription.unsubscribe()
}
export async function signIn(email: string, password: string, create: boolean) {
  const { data, error } = create
    ? await auth.signUp({ email, password })
    : await auth.signInWithPassword({ email, password })
  if (error) throw error
  return !!data.session
}
export async function signOut() {
  const { error } = await auth.signOut({ scope: 'local' })
  if (error) throw error
}
async function request(
  user: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  body?: object,
  revision?: number,
) {
  const { data, error } = await auth.getSession()
  const session = data.session
  if (error || !session || session.user.id !== user) throw Error('Sign in again to sync settings.')
  const url = new URL('/rest/v1/nexus_preferences', origin)
  url.searchParams.set('select', 'dark,reduced,font,revision')
  if (method !== 'POST') url.searchParams.set('user_id', 'eq.' + user)
  if (revision) url.searchParams.set('revision', 'eq.' + revision)
  const response = await fetch(url, {
    method,
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
    cache: 'no-store',
    headers: {
      apikey: publishableKey,
      Authorization: 'Bearer ' + session.access_token,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (response.status === 409) throw Error('Settings changed on another device. Sync again.')
  if (!response.ok) throw Error('Could not sync settings. Check the connection and try again.')
  const rows = await response.json()
  if (!Array.isArray(rows) || rows.length > 1) throw Error('Unexpected settings response.')
  if (method !== 'GET' && !rows.length) throw Error('Settings changed on another device. Sync again.')
  return rows.length ? cloudSettings(rows[0]) : null
}
export const fetchSettings = (id: string) => request(id, 'GET')
export async function pushSettings(id: string, preferences: Preferences, remote: CloudSettings | null) {
  const body = settings(preferences)
  return (await (remote
    ? request(id, 'PATCH', { ...body, revision: remote.revision + 1 }, remote.revision)
    : request(id, 'POST', body)))!
}
export const clearSettings = (id: string, remote: CloudSettings) =>
  request(id, 'DELETE', undefined, remote.revision)

export async function hasGithub() {
  const response = await fetch(origin + '/auth/v1/settings', {
    credentials: 'omit',
    redirect: 'error',
    headers: { apikey: publishableKey },
    signal: AbortSignal.timeout(8000),
  })
  return response.ok && (await response.json()).external?.github === true
}
export async function startGithub() {
  const { data, error } = await auth.signInWithOAuth({
    provider: 'github',
    options: { skipBrowserRedirect: true, redirectTo: accountCallback },
  })
  if (error) throw error
  const params = new URL(data.url).searchParams
  if (params.get('code_challenge_method')?.toLowerCase() !== 's256')
    throw Error('Use a secure browser to sign in.')
  return params.get('code_challenge') || ''
}
export async function finishGithub(value: string) {
  if (!/^[a-z0-9-]{24,128}$/i.test(value)) throw Error('Invalid sign-in code.')
  const { error } = await auth.exchangeCodeForSession(value)
  if (error) throw error
}
