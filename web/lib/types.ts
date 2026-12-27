export type Me = {
  username: string
  settings: { tz: string; lang: 'es' | 'en'; theme: string; region: string }
  hasTmdb: boolean
  private: {
    notifyUrl: string
    calendarKey: string | null
    server: { contact: string; sourceUrl: string; trustProxy: boolean; locked: string[] }
  } | null
  kinds: { slug: string; mode: string; label?: string; plural?: string; unit?: string; custom?: boolean }[]
  credits: { text: string; url: string }[]
}
