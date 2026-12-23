import { describe, expect, it } from 'vitest'

import { resolveApiBase } from './api'

describe('resolveApiBase', () => {
  it('uses the same origin when nothing is set', () => {
    expect(resolveApiBase({})).toBe('/api/v1')
    expect(resolveApiBase({ VITE_API_BASE_URL: ' ', VITE_API_URL: '' })).toBe('/api/v1')
  })

  it('reads VITE_API_BASE_URL and keeps VITE_API_URL as a fallback', () => {
    expect(resolveApiBase({ VITE_API_BASE_URL: 'https://api.example.com', VITE_API_URL: 'https://old.example.com' })).toBe('https://api.example.com/api/v1')
    expect(resolveApiBase({ VITE_API_BASE_URL: '', VITE_API_URL: 'https://old.example.com' })).toBe('https://old.example.com/api/v1')
  })

  it('accepts a trailing slash or a full API address', () => {
    expect(resolveApiBase({ VITE_API_BASE_URL: 'https://api.example.com/' })).toBe('https://api.example.com/api/v1')
    expect(resolveApiBase({ VITE_API_BASE_URL: 'https://api.example.com/api/v1/' })).toBe('https://api.example.com/api/v1')
  })
})
