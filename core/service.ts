// A publishable client key is safe to ship. No server-side credentials belong here.
export const accountService: { origin: string; publishableKey: string } = {
  origin: '',
  publishableKey: '',
}
export function validService({ origin, publishableKey }: typeof accountService) {
  return (
    /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(origin) &&
    /^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)
  )
}
export function isAccountRequest(url: string) {
  if (!validService(accountService)) return false
  const dest = new URL(url)
  return (
    dest.origin === accountService.origin &&
    (dest.pathname.startsWith('/auth/v1/') || dest.pathname === '/rest/v1/nexus_preferences')
  )
}

// Never pass a renderer-provided URL to the OS. Rebuild the provider URL
// from the client's public PKCE challenge and the fixed production callback.
export const accountCallback = 'https://nexus-studio-henna.vercel.app/ide/github.html'
export function providerUrl(challenge: string, service = accountService) {
  if (!validService(service) || typeof challenge !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(challenge))
    throw Error('Invalid sign-in request.')
  const url = new URL('/auth/v1/authorize', service.origin)
  url.search = new URLSearchParams({
    provider: 'github',
    redirect_to: accountCallback,
    code_challenge_method: 's256',
    code_challenge: challenge,
  }).toString()
  return url.href
}
