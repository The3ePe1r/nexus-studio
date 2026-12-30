import type { User } from '../types/user'

export async function login(
  name = 'Alex'
): Promise<User> {
  const id = name.toLowerCase()
  return { id, name }
}
