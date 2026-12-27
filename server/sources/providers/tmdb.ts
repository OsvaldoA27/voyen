import type { Unit } from '../../library/works.ts'
import { AppError } from '../../core/errors.ts'
import { fetchJson } from '../../core/net.ts'
import { places, placesFromClaims } from '../places.ts'
import type { Relation } from '../../library/groups.ts'
import { type Ctx, type Provider, enc, year, some, claimsOf } from './common.ts'

const IMG = 'https://image.tmdb.org/t/p/'

const tm = (path: string, c: Ctx, params = '') => {
  if (!c.tmdbKey) throw new AppError(422, 'Falta la clave de TMDB')
  const bearer = c.tmdbKey.length > 40
  return fetchJson(
    `https://api.themoviedb.org/3/${path}?language=${c.lang === 'es' ? `es-${c.region}` : 'en-US'}${params}${bearer ? '' : `&api_key=${enc(c.tmdbKey)}`}`,
    bearer ? { headers: { authorization: `Bearer ${c.tmdbKey}` } } : {},
  )
}

/** Falla con un mensaje claro si la clave no sirve. */
export const checkTmdb = (c: Ctx) =>
  tm('configuration', c).catch(e => {
    throw e.message.endsWith('401') ? new AppError(422, 'TMDB no reconoce esa clave') : e
  })

export const tmdb: Provider = {
  name: 'TMDB',
  kinds: ['movie', 'tv'],
  needsKey: true,
  credit: {
    text: 'This application uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB. Disponibilidad por JustWatch.',
    url: 'https://www.themoviedb.org',
  },
  async search(q, kind, c) {
    return (await tm(`search/${kind}`, c, `&query=${enc(q)}`)).results.slice(0, 12).map((r: any) => ({
      provider: 'tmdb',
      externalId: `${kind}/${r.id}`,
      kind,
      title: r.title ?? r.name,
      subtitle: r.original_title ?? r.original_name,
      year: year(r.release_date ?? r.first_air_date),
      coverUrl: r.poster_path ? `${IMG}w342${r.poster_path}` : null,
    }))
  },
  async details(id, _k, c) {
    const [, kind, n] = /^(movie|tv)\/(\d+)$/.exec(id) ?? []
    if (!n) throw new AppError(422, 'Identificador no válido')
    const d = await tm(`${kind}/${n}`, c, '&append_to_response=external_ids,watch/providers,alternative_titles,credits')
    const units: Unit[] = [],
      seasons = (d.seasons ?? []).map((s: any) => s.season_number)
    for (let i = 0; i < seasons.length; i += 20) {
      const part = seasons.slice(i, i + 20),
        s = await tm(`tv/${n}`, c, `&append_to_response=${part.map((x: number) => `season/${x}`).join(',')}`)
      for (const x of part)
        for (const e of s[`season/${x}`]?.episodes ?? [])
          units.push({
            season: x,
            number: e.episode_number,
            title: e.name,
            runtime: e.runtime,
            airDate: e.air_date || null,
          })
    }
    const w = d['watch/providers']?.results?.[c.region],
      alt = d.alternative_titles?.titles ?? d.alternative_titles?.results ?? [],
      wd = d.external_ids?.wikidata_id
    // TMDB dice qué hay en tu país; Wikidata, la página exacta. Solo se enlaza lo que TMDB confirma.
    const here = places(
        [...(w?.flatrate ?? []), ...(w?.free ?? []), ...(w?.ads ?? [])].map((x: any) => ({ name: x.provider_name })),
      ),
      direct =
        here.length && /^Q\d+$/.test(wd ?? '') ? placesFromClaims(await claimsOf(wd).catch(() => ({})), kind) : [],
      saga = d.belongs_to_collection
        ? ((await tm(`collection/${d.belongs_to_collection.id}`, c).catch(() => null))?.parts ?? [])
        : []
    return {
      provider: 'tmdb',
      externalId: id,
      kind,
      title: d.title ?? d.name,
      originalTitle: d.original_title ?? d.original_name,
      year: year(d.release_date ?? d.first_air_date),
      creator:
        (d.created_by?.length ? d.created_by : d.credits?.crew?.filter((x: any) => x.job === 'Director'))
          ?.map((x: any) => x.name)
          .slice(0, 2)
          .join(', ') || null,
      coverUrl: d.poster_path ? `${IMG}w500${d.poster_path}` : null,
      backdropUrl: d.backdrop_path ? `${IMG}w1280${d.backdrop_path}` : null,
      summary: d.overview || null,
      runtime: d.runtime || d.episode_run_time?.[0] || null,
      ended: kind === 'movie' || ['Ended', 'Canceled'].includes(d.status),
      genres: d.genres?.map((g: any) => g.name),
      watch: places(
        direct.filter(p => here.some(h => h.name === p.name)),
        here,
      ),
      relations: saga
        .filter((x: any) => String(x.id) !== n)
        .map((x: any): Relation => ({
          provider: 'tmdb',
          externalId: `movie/${x.id}`,
          kind: 'movie',
          title: x.title,
          year: year(x.release_date),
          role: (x.release_date || '9999') < (d.release_date || '9999') ? 'before' : 'after',
        })),
      links: some([
        w?.link && { label: 'Opciones para verla', url: w.link },
        { label: 'TMDB', url: `https://www.themoviedb.org/${id}` },
      ]),
      aliases: alt.map((x: any) => x.title),
      units,
      also: some([
        d.external_ids?.imdb_id && { provider: 'imdb', externalId: d.external_ids.imdb_id },
        d.external_ids?.tvdb_id && { provider: 'tvdb', externalId: String(d.external_ids.tvdb_id) },
      ]),
    }
  },
}
