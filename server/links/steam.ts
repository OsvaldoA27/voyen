import { z } from 'zod'
import { type DB, now } from '../core/db.ts'
import { AppError } from '../core/errors.ts'
import { fetchJson, safeGet } from '../core/net.ts'
import { type CaptureInput, capture, findExact } from '../library/capture.ts'
import type { Service } from './index.ts'

type Config = { user: string; key: string }
/** Lo que se sabe de un juego: minutos ya anotados y, si subió, el total nuevo y desde cuándo no cambia. */
type Known = { min: number; next?: number; since?: number }
type Cursor = { read: number; games: Record<string, Known> }
/**
 * ponytail: Steam solo da el total por juego, no las sesiones. Se anota cuando el total lleva este rato quieto;
 * si en la práctica parte una sesión en dos, se sube.
 */
const QUIET = 40 * 60e3
/** Sin tocarlo en este tiempo ya no es algo que estés jugando. */
const IDLE = 60 * 864e5

async function ask(path: string, key: string, params: Record<string, string>) {
  try {
    return (await fetchJson(`https://api.steampowered.com/${path}/?${new URLSearchParams({ ...params, key })}`))
      ?.response
  } catch (e) {
    if (e instanceof AppError && / (400|401|403)$/.test(e.message)) throw new AppError(422, 'Steam no aceptó la clave')
    throw e
  }
}
/** Sirve el número, el nombre o la dirección del perfil. */
export function profileOf(user: string) {
  const p = /steamcommunity\.com\/(?:id|profiles)\/([^/?#]+)/i.exec(user)?.[1] ?? user
  return /^7656119\d{10}$/.test(p) ? { id: p } : { name: p }
}
async function idOf({ user, key }: Config) {
  const p = profileOf(user)
  if (p.id) return p.id
  const r = await ask('ISteamUser/ResolveVanityURL/v1', key, { vanityurl: p.name! })
  if (!r?.steamid) throw new AppError(422, 'Steam no conoce ese perfil')
  return r.steamid as string
}
async function gamesOf(steamid: string, key: string) {
  const r = await ask('IPlayerService/GetOwnedGames/v1', key, {
    steamid,
    include_appinfo: '1',
    include_played_free_games: '1',
  })
  // Un perfil privado no es un error para Steam: contesta vacío.
  if (r?.game_count == null)
    throw new AppError(422, 'Steam no deja ver tus juegos. Pon públicos los detalles de los juegos en tu privacidad')
  return (r.games ?? []) as { appid: number; name?: string; playtime_forever: number; rtime_last_played?: number }[]
}

/** Lo jugado antes de conectar. Entra sin fecha: nadie sabe cómo se repartió. Lo que ya habías anotado se descuenta. */
function putBefore(db: DB, user: number, c: CaptureInput, last: number) {
  const ids = findExact(db, user, c),
    had = ids.length === 1 ? ids[0] : null,
    status = had && db.get('select status s from entries where user_id=? and work_id=?', user, had)!.s,
    logged = had
      ? db.get('select coalesce(sum(minutes),0) m from events where user_id=? and work_id=?', user, had)!.m
      : 0
  if (c.minutes! <= logged) return
  const r = capture(db, user, { ...c, at: null, minutes: c.minutes! - logged })
  // Anotar algo viejo no significa que lo estés jugando ahora.
  if (r.status === 'logged' && (status || last < Date.now() - IDLE))
    db.run('update entries set status=? where user_id=? and work_id=?', status || 'paused', user, r.workId!)
}

export const steam: Service<Config> = {
  config: z.object({
    user: z.string().trim().min(2).max(200),
    key: z
      .string()
      .trim()
      .regex(/^[a-f0-9]{32}$/i, 'Clave no válida'),
  }),
  secret: ['key'],
  enrich: true,
  async check(c) {
    const id = await idOf(c)
    const p = (await ask('ISteamUser/GetPlayerSummaries/v2', c.key, { steamids: id }))?.players?.[0]
    if (!p) throw new AppError(422, 'Steam no conoce ese perfil')
    await gamesOf(id, c.key)
    return p.personaname || id
  },
  cover: async (_, id) =>
    (
      await safeGet(`https://cdn.cloudflare.steamstatic.com/steam/apps/${encodeURIComponent(id)}/library_600x900.jpg`, {
        maxBytes: 5e6,
        accept: /^image\//,
      })
    ).body,
  async sync({ db, user, config, cursor, save }) {
    const first = !cursor,
      old = (cursor ? JSON.parse(cursor) : { read: 0, games: {} }) as Cursor,
      list = await gamesOf(await idOf(config), config.key),
      read = Date.now(),
      // Un juego que hoy no viene puede volver: se conserva lo que se sabía de él.
      games = { ...old.games }
    // Falla aquí si ya quitaron la conexión, antes de anotar nada.
    save(cursor)
    for (const g of list) {
      const total = Math.round(g.playtime_forever) || 0,
        last = (g.rtime_last_played ?? 0) * 1000,
        was = games[g.appid]
      if (!g.name || total <= (was?.min ?? 0)) {
        games[g.appid] = { min: Math.max(total, was?.min ?? 0) }
        continue
      }
      const input: CaptureInput = {
        kind: 'game',
        title: g.name.replace(/[™®©]/g, '').trim(),
        platform: 'Steam',
        source: 'steam',
        sure: true,
        externalIds: [{ provider: 'steam', externalId: String(g.appid) }],
        dedupeKey: `steam:${g.appid}:${total}`,
        minutes: total - (was?.min ?? 0),
      }
      // Más minutos de los que han pasado no se jugaron desde la última lectura: el juego estaba oculto.
      const hidden = !was && total > (read - old.read) / 6e4
      if (first || hidden) putBefore(db, user, { ...input, minutes: total }, last)
      else {
        const since = was?.next === total ? was.since! : read
        if (read - since < QUIET) {
          games[g.appid] = { min: was?.min ?? 0, next: total, since }
          continue
        }
        capture(db, user, { ...input, at: last ? new Date(last).toISOString() : now() })
      }
      games[g.appid] = { min: total }
    }
    save(JSON.stringify({ read, games } satisfies Cursor))
  },
}
