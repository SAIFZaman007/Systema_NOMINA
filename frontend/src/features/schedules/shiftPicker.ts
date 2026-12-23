/** Pure helpers for the shift picker of Asignar Horarios (arrow-down menu + "Horario" select). */
import type { Shift } from '../shifts/api'

/**
 * Shifts that carry at least one of `tagIds` (the same "any tag" rule as the Turnos filter).
 * No tags selected means no filter.
 */
export function filterShiftsByTags(shifts: Shift[], tagIds: readonly string[]): Shift[] {
  if (!tagIds.length) return shifts
  const wanted = new Set(tagIds)
  return shifts.filter((s) => s.tags.some((tag) => wanted.has(tag.id)))
}

/**
 * Options for one cell: the (filtered) list plus the shift already assigned to the cell, so a filter
 * never hides or blanks an existing assignment. The current shift goes first when the filter excludes it.
 */
export function pickerOptions(shifts: Shift[], current: Shift | undefined): Shift[] {
  if (!current || shifts.some((s) => s.id === current.id)) return shifts
  return [current, ...shifts]
}

/** Tag ids from the `etiquetas` URL param, limited to tags that still exist once tags are loaded. */
export function parseTagParam(raw: string | null, known?: readonly { id: string }[]): string[] {
  const ids = [...new Set((raw ?? '').split(',').map((s) => s.trim()).filter(Boolean))]
  if (!known) return ids
  const valid = new Set(known.map((t) => t.id))
  return ids.filter((id) => valid.has(id))
}
