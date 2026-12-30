import { login } from '../api/auth'
import { saveSession } from '../lib/session'

export function LoginForm() {
  async function handleLogin() {
    const user = await login('Alex')
    saveSession(user)
  }

  return (
    <button onClick={handleLogin}>
      Sign in
    </button>
  )
}
