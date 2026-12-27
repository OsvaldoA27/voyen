import { join } from 'node:path'
import { openDb } from './core/db.ts'
import { backup } from './sources/jobs.ts'
const dir = process.env.DATA_DIR ?? 'data',
  db = openDb(join(dir, 'voyen.db'))
console.log(backup(db, join(dir, 'backups')))
db.close()
