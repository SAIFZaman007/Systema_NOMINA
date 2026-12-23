import { describe, expect, it } from 'vitest'

import { ApiError } from '../../lib/api'
import { peopleTable } from '../catalog/mockDb'
import { usersService } from './service'

const first = () => peopleTable.all()[5]!

describe('usersService (mock)', () => {
  it('saves labour data and children with the person', async () => {
    const { id, ...input } = first()
    const children = [{ id: 'c1', name: 'Hijo Demo', birth_date: '2020-02-02', birth_certificate: null }]
    const saved = await usersService.update(id, { ...input, labor: { ...input.labor, blood_type: 'AB-', children_count: 1 }, children })
    expect(saved.labor.blood_type).toBe('AB-')
    expect(peopleTable.all().find((p) => p.id === id)?.children).toEqual(children)
  })

  it('rejects an invalid phone, incomplete bank data and a children count below the list', async () => {
    const { id, ...input } = first()
    await expect(usersService.update(id, { ...input, phone: '123' })).rejects.toMatchObject({ status: 422 })
    await expect(usersService.update(id, { ...input, labor: { ...input.labor, bank_name: 'Banco Demo', bank_account_number: null } })).rejects.toBeInstanceOf(ApiError)
    await expect(
      usersService.update(id, {
        ...input,
        labor: { ...input.labor, children_count: 0 },
        children: [{ id: 'c1', name: 'X', birth_date: '2020-01-01', birth_certificate: null }],
      }),
    ).rejects.toMatchObject({ status: 422 })
  })

  it('keeps the external ID unique, since sync matches people by it', async () => {
    const [a, b] = peopleTable.all()
    const { id, ...input } = b!
    await expect(usersService.update(id, { ...input, external_id: a!.external_id })).rejects.toMatchObject({ status: 409 })
  })

  it('reports how many people the sync matched and how many have no external ID', async () => {
    const rows = peopleTable.all()
    const linked = rows.filter((p) => p.external_id).length
    const result = await usersService.sync()
    expect(result).toMatchObject({ matched: linked, unlinked: rows.length - linked, updated: 0, created: 0, missing: [] })
    expect(Date.parse(result.synced_at)).not.toBeNaN()
  })

  it('saves person files and spouse_works with the person', async () => {
    const { id, ...input } = first()
    const documents = [{ id: 'd1', name: 'contrato.pdf', size: 10, uploaded_at: '2026-12-17T00:00:00.000Z', url: null }]
    const saved = await usersService.update(id, { ...input, labor: { ...input.labor, spouse_works: true }, documents })
    expect(saved.documents).toEqual(documents)
    expect(peopleTable.all().find((p) => p.id === id)?.labor.spouse_works).toBe(true)
  })

  it('fills defaults for people saved by an older build', async () => {
    const legacy = peopleTable.all()[0]!
    const { labor: _labor, children: _children, phone: _phone, documents: _documents, ...old } = legacy
    peopleTable.update((rows) => rows.map((p) => (p.id === legacy.id ? (old as typeof legacy) : p)))
    const rows = await usersService.all({ search: legacy.cedula })
    expect(rows[0]?.labor.children_count).toBe(0)
    expect(rows[0]?.children).toEqual([])
    expect(rows[0]?.phone).toBeNull()
    expect(rows[0]?.documents).toEqual([])
    expect(rows[0]?.labor.spouse_works).toBeNull()
  })

  it('accepts PDF or image certificates up to 5 MB and keeps only metadata', async () => {
    const doc = await usersService.uploadDocument(new File(['%PDF-1.7'], 'acta.pdf', { type: 'application/pdf' }))
    expect(doc).toMatchObject({ name: 'acta.pdf', size: 8, url: null })
    await expect(usersService.uploadDocument(new File(['x'], 'a.exe', { type: 'application/x-msdownload' }))).rejects.toMatchObject({ status: 422 })
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.pdf', { type: 'application/pdf' })
    await expect(usersService.uploadDocument(big)).rejects.toMatchObject({ status: 422 })
  })
})
