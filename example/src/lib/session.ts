import type { User } from '../types/user'

export function saveSession(user: User) {
  const data = JSON.stringify(user)
  localStorage.setItem('user', data)
}
