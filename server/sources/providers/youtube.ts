import { AppError } from '../../core/errors.ts'
import { fetchJson } from '../../core/net.ts'
import { type Provider, enc } from './common.ts'

export const youtubeId = (u: string) =>
  /^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})(?![\w-])/.exec(
    u,
  )?.[1] ?? null

export const youtube: Provider = {
  name: 'YouTube',
  kinds: ['video'],
  credit: { text: 'Títulos y miniaturas de YouTube', url: 'https://www.youtube.com' },
  async search(q) {
    const id = youtubeId(q)
    if (!id) return []
    const d = await this.details(id, 'video', { region: 'MX', lang: 'es' })
    return [
      { provider: 'youtube', externalId: id, kind: 'video', title: d.title, subtitle: d.creator, coverUrl: d.coverUrl },
    ]
  },
  async details(id) {
    if (!/^[\w-]{11}$/.test(id)) throw new AppError(422, 'Identificador no válido')
    const url = `https://www.youtube.com/watch?v=${id}`,
      d = await fetchJson(`https://www.youtube.com/oembed?format=json&url=${enc(url)}`)
    return {
      provider: 'youtube',
      externalId: id,
      kind: 'video',
      title: d.title,
      creator: d.author_name,
      coverUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      ended: true,
      watch: [{ name: 'YouTube', url }],
      links: [{ label: 'YouTube', url }],
    }
  },
}
