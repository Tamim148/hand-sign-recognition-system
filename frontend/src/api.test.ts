import { describe, expect, it, vi } from 'vitest'
import { ApiError, api } from './api'

const doc = { cookie: '' }
vi.stubGlobal('document', doc)

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

describe('api client', () => {
  it('bootstraps the CSRF cookie once, then sends it on unsafe requests', async () => {
    doc.cookie = ''
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url === '/api/v1/auth/csrf') doc.cookie = 'csrftoken=abc123'
      return json({ detail: 'ok' })
    })
    vi.stubGlobal('fetch', fetchMock)

    await api.logout()
    await api.logout()

    const urls = fetchMock.mock.calls.map((c) => c[0])
    expect(urls).toEqual(['/api/v1/auth/csrf', '/api/v1/auth/logout', '/api/v1/auth/logout'])
    const init = fetchMock.mock.calls[1][1]!
    expect((init.headers as Record<string, string>)['X-CSRFToken']).toBe('abc123')
  })

  it('surfaces string details and readable validation messages', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ detail: 'Invalid email or password.' }, 401)))
    await expect(api.me()).rejects.toEqual(new ApiError(401, 'Invalid email or password.'))

    const invalid = { loc: ['body', 'payload', 'email'], msg: 'value is not a valid email address', type: 'value_error' }
    vi.stubGlobal('fetch', vi.fn(async () => json({ detail: [invalid] }, 422)))
    await expect(api.me()).rejects.toMatchObject({ status: 422, message: 'value is not a valid email address' })

    vi.stubGlobal('fetch', vi.fn(async () => new Response('<h1>Bad gateway</h1>', { status: 502 })))
    await expect(api.me()).rejects.toMatchObject({ status: 502, message: 'The OpenSign server had a problem. Please try again.' })
  })
})
