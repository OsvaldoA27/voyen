import type { DB } from '../core/db.ts'

/** Con qué se puede filtrar y qué sugerir al escribir. */
export const facets = (db: DB, userId: number) => ({
  platforms: db
    .all(
      'select platform v, count(*) n from events where user_id=? and platform is not null group by platform collate nocase order by n desc limit 40',
      userId,
    )
    .map(r => r.v as string),
  devices: db
    .all(
      'select device v, count(*) n from events where user_id=? and device is not null group by device collate nocase order by n desc limit 20',
      userId,
    )
    .map(r => r.v as string),
  companions: db
    .all(
      'select companions v, count(*) n from events where user_id=? and companions is not null group by companions collate nocase order by n desc limit 20',
      userId,
    )
    .map(r => r.v as string),
  tags: db
    .all(
      'select j.value v, count(*) n from entries e, json_each(e.tags) j where e.user_id=? group by 1 order by n desc limit 60',
      userId,
    )
    .map(r => r.v as string),
  sagas: db
    .all(
      'select distinct saga v from entries where user_id=? and saga is not null order by saga collate nocase',
      userId,
    )
    .map(r => r.v as string),
  kinds: db.all(
    'select w.kind k, count(*) n from entries e join works w on w.id=e.work_id where e.user_id=? group by 1 order by n desc',
    userId,
  ) as { k: string; n: number }[],
  statuses: db.all('select status s, count(*) n from entries where user_id=? group by 1', userId) as {
    s: string
    n: number
  }[],
})
