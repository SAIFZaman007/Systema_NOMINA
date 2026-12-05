import { delay } from '../../lib/mock'
import { costCentersTable, locationsTable, peopleTable } from './mockDb'
import type { CostCenter, Location, Person } from './types'

/** Read-only master data. Milestone 3: GET /locations, /cost-centers, /people?location_id=… */
export interface CatalogService {
  locations(): Promise<Location[]>
  costCenters(): Promise<CostCenter[]>
  workers(locationId?: string): Promise<Person[]>
  /** Everyone, including inactive people (for name lookups in historical records). */
  people(): Promise<Person[]>
}

export const catalogService: CatalogService = {
  async locations() {
    await delay(120)
    return locationsTable.all()
  },
  async costCenters() {
    await delay(120)
    return costCentersTable.all()
  },
  async people() {
    await delay(150)
    return peopleTable.all()
  },
  async workers(locationId) {
    await delay(150)
    return peopleTable
      .all()
      .filter((p) => p.is_active && (!locationId || p.location_id === locationId))
      .sort((a, b) => a.last_name.localeCompare(b.last_name, 'es'))
  },
}
