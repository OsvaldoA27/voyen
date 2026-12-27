import { z } from 'zod'
import { type Bulk, MAX_BULK, bulk, restoreBulk } from '../library/bulk.ts'
import { type App, type Kit, U, body, str } from './http.ts'
import { STATUSES } from '../library/kinds.ts'

const Id = z.number().int().positive(),
  Tag = str(40).min(1)
const Action = z.discriminatedUnion('do', [
  z.object({ do: z.literal('status'), status: z.enum(STATUSES) }),
  z.object({ do: z.literal('favorite'), on: z.boolean() }),
  z.object({ do: z.literal('tag'), tag: Tag }),
  z.object({ do: z.literal('untag'), tag: Tag }),
  z.object({ do: z.literal('list'), list: Id }),
  z.object({ do: z.literal('remove') }),
])
export function bulkRoutes(app: App, { db }: Kit) {
  app.post('/api/bulk', async c => {
    const b = await body(c, z.object({ ids: z.array(Id).min(1).max(MAX_BULK), actions: z.array(Action).min(1).max(5) }))
    return c.json({ before: bulk(db, U(c), b.ids, b.actions as Bulk[]) })
  })
  app.post('/api/bulk/undo', async c => {
    // Unir fichas puede dejar más etiquetas de las que se aceptan al escribirlas.
    const Before = z.object({
      id: Id,
      status: z.enum(STATUSES).optional(),
      favorite: z.boolean().optional(),
      tags: z.array(str(200)).max(500).optional(),
    })
    restoreBulk(db, U(c), await body(c, z.array(Before).min(1).max(MAX_BULK)))
    return c.json({ ok: true })
  })
}
