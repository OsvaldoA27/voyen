export type Me = {
  username: string
  settings: { tz: string; lang: 'es' | 'en'; theme: string; region: string }
  hasTmdb: boolean
  kinds: { slug: string; mode: string; label?: string; plural?: string; unit?: string; custom?: boolean }[]
  credits: { text: string; url: string }[]
}
