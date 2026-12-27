export type Me = {
  id: number
  name: string
  role: 'admin' | 'member' | 'child'
  color: number
  hasPin: boolean
  hasPassword: boolean
  profiles: number
  username: string
  settings: {
    tz: string
    lang: 'es' | 'en'
    theme: string
    region: string
    shareHome?: 'none' | 'planned'
    togetherLog?: boolean
    goals?: Record<string, number>
    guides?: string[]
    hideTitles?: boolean
    views?: { name: string; query: string }[]
  }
  hasTmdb: boolean
  music: boolean
  /** A cuánta gente sigo. */
  follows: number
  publicUrl: string
  private: {
    notifyUrl: string
    calendarKey: string | null
    server: { contact: string; sourceUrl: string; trustProxy: boolean; publicUrl: string; locked: string[] } | null
  } | null
  kinds: { slug: string; mode: string; label?: string; plural?: string; unit?: string; custom?: boolean }[]
  credits: { text: string; url: string }[]
}
