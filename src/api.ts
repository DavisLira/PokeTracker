import type { Action, RoomPreview, RoomSummary, RoomView, Settings } from '../shared/types.ts'

export interface Me {
  id: string
  username: string
}

export class ApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, body?: unknown): Promise<T> {
  const isFile = body instanceof Blob
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? {} : { 'Content-Type': isFile ? 'application/octet-stream' : 'application/json' },
      body: body === undefined ? undefined : isFile ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('Sem conexão com o servidor. Confira sua internet e tente de novo.', 0)
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(data?.error ?? 'O servidor não respondeu direito. Tente de novo.', res.status)
  return data as T
}

export const api = {
  me: () => request<Me | null>('/me'),
  signup: (username: string, password: string) => request<Me>('/signup', { username, password }),
  login: (username: string, password: string) => request<Me>('/login', { username, password }),
  logout: () => request('/logout', {}),
  rooms: () => request<RoomSummary[]>('/rooms'),
  createRoom: (settings: Settings) => request<RoomView>('/rooms', settings),
  room: (code: string) => request<RoomView | RoomPreview>(`/rooms/${code}`),
  join: (code: string) => request<RoomView>(`/rooms/${code}/join`, {}),
  sendSave: (code: string, file: File) => request<RoomView>(`/rooms/${code}/save`, file),
  act: (code: string, action: Action) => request<RoomView | null>(`/rooms/${code}/action`, action),
}
