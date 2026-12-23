import type { FieldErrors } from 'react-hook-form'

/** Flattens react-hook-form's nested errors into [path, message] pairs, in form order. */
export function errorPaths(errors: FieldErrors, prefix = ''): [string, string][] {
  const out: [string, string][] = []
  for (const [key, value] of Object.entries(errors)) {
    if (!value || typeof value !== 'object') continue
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof (value as { message?: unknown }).message === 'string' && 'type' in value) out.push([path, (value as { message: string }).message])
    else out.push(...errorPaths(value as FieldErrors, path))
  }
  return out
}

/** DOM id of a form field, shared by the dialog and the scroll-to-first-error logic. */
export const fieldId = (path: string) => `u-${path.replace(/\./g, '-')}`
