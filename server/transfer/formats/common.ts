import type { CaptureInput } from '../../library/capture.ts'
import type { ColumnMap, DateOrder, SheetInfo } from '../sheet.ts'
import type { Listen } from '../../library/music.ts'
import { AppError } from '../../core/errors.ts'
import type { Group } from '../series.ts'
import type { Status } from '../../library/kinds.ts'

export type ImportRow = CaptureInput & {
  day?: string | null
  event: boolean
  status?: Status
  rating?: number | null
  notes?: string | null
  tags?: string[]
  total?: number | null
}

export type Parsed = {
  rows: ImportRow[]
  listens?: Listen[]
  dateOrder?: DateOrder
  ambiguous?: boolean
  skipped: number
  sheet?: SheetInfo
  /** Nombres que se tomaron, o se podrían tomar, como series. */
  series?: Group[]
}
export type Options = { dateOrder?: DateOrder; map?: ColumnMap; kind?: string; series?: string[] }

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [[]]
  let f = '',
    q = false
  text = text.replace(/^\uFEFF/, '')
  // Excel en español separa con punto y coma; al copiar de una hoja llegan tabuladores.
  const head1 = text.slice(0, (text.indexOf('\n') + 1 || text.length + 1) - 1).replace(/"[^"]*"/g, ''),
    sep = [',', ';', '\t'].reduce((a, b) => (head1.split(b).length > head1.split(a).length ? b : a))
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          f += '"'
          i++
        } else q = false
      } else f += c
    } else if (c === '"') q = true
    else if (c === sep) {
      rows.at(-1)!.push(f)
      f = ''
    } else if (c === '\n') {
      rows.at(-1)!.push(f)
      f = ''
      rows.push([])
    } else if (c !== '\r') f += c
  }
  if (q) throw new AppError(422, 'El CSV está incompleto: hay comillas sin cerrar')
  rows.at(-1)!.push(f)
  const [head, ...body] = rows.filter(r => r.length > 1 || r[0])
  return (body ?? []).map(r => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ''])))
}

export const need = (rows: Record<string, string>[], cols: string[], what: string) => {
  if (!rows.length || cols.some(c => !(c in rows[0])))
    throw new AppError(422, `El archivo no parece ser de ${what}. Se esperaban las columnas: ${cols.join(', ')}`)
}

export const isoDay = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null
}
