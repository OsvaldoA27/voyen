import type { DB } from '../core/db.ts'

export function history(
  db: DB,
  userId: number,
  f: { before?: string; workId?: number; kind?: string; q?: string; limit?: number },
) {
  const w = ['v.user_id=?'],
    p: (string | number)[] = [userId]
  if (f.workId) {
    w.push('v.work_id=?')
    p.push(f.workId)
  } else w.push('v.at is not null')
  if (f.kind) {
    w.push('w.kind=?')
    p.push(f.kind)
  }
  if (f.q) {
    w.push(
      "(instr(lower(w.title),lower(?)) or instr(lower(coalesce(v.label,'')),lower(?)) or instr(lower(coalesce(v.note,'')),lower(?)))",
    )
    p.push(f.q, f.q, f.q)
  }
  if (f.before) {
    const [at, id] = f.before.split('_')
    // Lo que no tiene fecha va al final, así que también se recorre por página.
    if (at) {
      w.push(`(v.at<? or (v.at=? and v.id<?)${f.workId ? ' or v.at is null' : ''})`)
      p.push(at, at, Number(id) || 0)
    } else {
      w.push('v.at is null and v.id<?')
      p.push(Number(id) || 0)
    }
  }
  const limit = f.limit ?? 60
  const rows = db.all(
    `select v.*, w.title, w.kind, w.cover_url, w.cover_file, w.refreshed_at, w.created_at as wc from events v join works w on w.id=v.work_id where ${w.join(' and ')} order by ${f.workId ? 'v.at is null, ' : ''}v.at desc, v.id desc limit ?`,
    ...p,
    limit + 1,
  )
  const items = rows.slice(0, limit).map(e => ({
    id: e.id as number,
    workId: e.work_id as number,
    title: e.title as string,
    kind: e.kind as string,
    cover: e.cover_url || e.cover_file ? `/api/covers/${e.work_id}?v=${(e.refreshed_at ?? e.wc).slice(0, 19)}` : null,
    run: e.run,
    season: e.season,
    numberFrom: e.number_from,
    number: e.number,
    label: e.label,
    minutes: e.minutes,
    estimated: !!e.estimated,
    at: e.at as string | null,
    day: e.day as string | null,
    platform: e.platform,
    device: e.device,
    companions: e.companions,
    note: e.note,
    url: e.url,
    rating: e.rating as number | null,
    source: e.source,
  }))
  const last = items.at(-1)
  return { items, next: rows.length > limit && last ? `${last.at ?? ''}_${last.id}` : null }
}

export type HistoryItem = ReturnType<typeof history>['items'][number]
