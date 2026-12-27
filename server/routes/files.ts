import type { Context } from 'hono'
import { createReadStream, statSync } from 'node:fs'
import { Readable } from 'node:stream'

/** Una imagen guardada, o 404 si no la hay. */
export const sendFile = (c: Context, f: string | null, cache: string) =>
  f
    ? c.body(Readable.toWeb(createReadStream(f)) as ReadableStream, 200, {
        'content-type': `image/${f.endsWith('.jpg') ? 'jpeg' : f.split('.').pop()}`,
        'content-length': String(statSync(f).size),
        'cache-control': cache,
      })
    : c.body(null, 404)
