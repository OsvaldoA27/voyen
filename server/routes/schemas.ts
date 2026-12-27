import { z } from 'zod'
import { num, opt, optUrl, stars, str } from './http.ts'

// Lo que varias rutas aceptan igual.
/** Una obra de una fuente. Título, año y portada solo se usan si la fuente no responde. */
export const FromSource = z.object({
  provider: str(40),
  externalId: str(2000),
  kind: str(40),
  title: opt(500),
  year: z.number().int().nullish(),
  coverUrl: optUrl.catch(null),
})
const date = z.string().refine(s => !Number.isNaN(Date.parse(s)), 'Fecha no válida')
export const Log = z.object({
  season: num.int().nullish(),
  numberFrom: num.nullish(),
  number: num.nullish(),
  label: opt(500),
  minutes: num.nullish(),
  at: date.nullish(),
  platform: opt(80),
  device: opt(80),
  companions: opt(200),
  note: opt(5000),
  url: optUrl,
  rating: stars.nullish(),
})
const ExtIds = z.array(z.object({ provider: str(40), externalId: str(300) })).max(10)
export const Capture = Log.extend({
  kind: str(40),
  title: str(500).min(1),
  creator: opt(300),
  coverUrl: optUrl,
  year: num.int().nullish(),
  externalIds: ExtIds.optional(),
  source: z
    .string()
    .regex(/^[a-z-]{1,30}$/)
    .optional(),
})
