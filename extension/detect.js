// Reconoce qué obra y qué capítulo hay en una página. Función pura sobre datos simples para poder probarla sin navegador.
globalThis.voyenDetect = (() => {
  const SEASON_EP = [
    /\bS(?:eason\s*)?(\d{1,2})\s*[:.,-]?\s*E(?:p(?:isode)?\.?\s*)?(\d{1,4})\b/i,
    /\bT(\d{1,2})\s*[:.,-]?\s*E(\d{1,4})\b/i,
    /\b(?:temporada|season)\s*(\d{1,2})\b.{0,12}?\b(?:episodio|episode|cap[ií]tulo|ep\.?)\s*(\d{1,4})/i,
    /\b(\d{1,2})x(\d{2,3})\b/,
  ]
  const EPISODE = /(?:\b(?:episodio|episode|ep\.?)\s*#?|\bE)(\d{1,4}(?:\.\d)?)\b/i
  const CHAPTER =
    /(?:\b(?:vol(?:umen|ume)?\.?\s*\d+\s*,?\s*)?\b(?:cap[ií]tulo|chapter|chap\.?|cap\.?|ch\.?)\s*#?\s*)(\d{1,5}(?:\.\d{1,2})?)\b/i
  const URL_CHAPTER = /(?:chapter|capitulo|chap|cap|ch)[-_/]?(\d{1,5})(?:[-_.](\d{1,2}))?(?=$|[/?#-])/i
  const NOISE =
    /\b(read|leer|watch|ver|online|gratis|free|manga|manhwa|manhua|webtoon|anime|novela?|en español|sub español|english|raw|full hd|hd)\b/gi
  const clean = s =>
    (s ?? '')
      .replace(/\s+/g, ' ')
      .replace(/^[\s\-–—|:·,»>]+|[\s\-–—|:·,»>(\[]+$/g, '')
      .trim()
  const flat = s =>
    (s ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[^a-z0-9]/g, '')
  const host = u => new URL(u).hostname.replace(/^(www|m)\./, '')
  // "Título | Sitio": quita los trozos que son el nombre del sitio.
  const parts = (s, p) => {
    const site = flat(p.siteName),
      h = flat(host(p.url).split('.').slice(-2, -1)[0])
    return clean(s)
      .split(/\s+[|»·–—-]\s+/)
      .filter(x => {
        const f = flat(x)
        return f && f !== site && f !== h && !(h.length > 4 && f.startsWith(h))
      })
  }
  const strip = s => {
    const x = clean(s.replace(NOISE, ' '))
    return x.length > 1 ? x : clean(s)
  }

  function split(text, re, p) {
    const m = re.exec(text)
    if (!m) return null
    const before = parts(text.slice(0, m.index), p),
      after = parts(text.slice(m.index + m[0].length), p)
    // "Obra - Capítulo 5: Título" o "Capítulo 5 - Obra"
    return { m, title: strip(before[0] ?? after.at(-1) ?? ''), label: before.length ? clean(after[0] ?? '') : '' }
  }
  const ld = (p, ...types) =>
    (p.jsonld ?? []).flatMap(x => x?.['@graph'] ?? x).find(x => types.some(t => [x?.['@type']].flat().includes(t)))
  const num = v => {
    const n = parseFloat(v)
    return Number.isFinite(n) ? n : null
  }

  return function detect(p) {
    let h
    try {
      h = host(p.url)
    } catch {
      return null
    }
    const base = { url: p.url, platform: p.siteName || h },
      out = o =>
        o.title ? Object.fromEntries(Object.entries({ ...base, ...o }).filter(([, v]) => v != null && v !== '')) : null

    if (h === 'youtube.com' || h === 'youtu.be') {
      if (!/[?&]v=|\/shorts\/|youtu\.be\//.test(p.url) || !p.yt?.channel) return null
      return out({
        kind: 'channel',
        title: clean(p.yt.channel),
        label: clean(p.yt.title),
        platform: 'YouTube',
        via: 'video',
      })
    }
    if (h === 'netflix.com') {
      if (!p.url.includes('/watch') || !p.netflix?.title) return null
      const e = EPISODE.exec(p.netflix.episode ?? ''),
        s = /\b[ST](\d+)\b/i.exec(p.netflix.episode ?? '')
      return out({
        kind: e ? 'tv' : 'movie',
        title: clean(p.netflix.title),
        number: num(e?.[1]),
        season: num(s?.[1]),
        label: clean(p.netflix.label),
        platform: 'Netflix',
        via: 'video',
      })
    }

    // WEBTOON reinicia el número en cada temporada del título; el de la dirección es continuo.
    if (h === 'webtoons.com') {
      const n = /\/viewer\?.*\bepisode_no=(\d+)/.exec(p.url)?.[1],
        [label, title] = clean(p.title).split(/\s+\|\s+/)
      return n && title ? out({ kind: 'manga', title, number: num(n), label, platform: 'WEBTOON', via: 'read' }) : null
    }

    const ep = ld(p, 'TVEpisode', 'Episode'),
      animeSite = /anime|crunchyroll/i.test(h)
    if (ep && num(ep.episodeNumber) != null && (ep.partOfSeries?.name || ep.partOfTVSeries?.name))
      return out({
        kind: animeSite ? 'anime' : 'tv',
        title: clean(ep.partOfSeries?.name ?? ep.partOfTVSeries.name),
        season: num(ep.partOfSeason?.seasonNumber),
        number: num(ep.episodeNumber),
        label: clean(ep.name),
        via: 'video',
      })
    const film = ld(p, 'Movie')
    if (film?.name && p.video)
      return out({ kind: 'movie', title: clean(film.name), year: num(film.datePublished), via: 'video' })

    const texts = [p.title, p.ogTitle, p.h1].filter(Boolean)
    if (p.video) {
      for (const x of texts)
        for (const re of SEASON_EP) {
          const r = split(x, re, p)
          if (r?.title)
            return out({
              kind: animeSite ? 'anime' : 'tv',
              title: r.title,
              season: num(r.m[1]),
              number: num(r.m[2]),
              label: r.label,
              via: 'video',
            })
        }
      for (const x of texts) {
        const r = split(x, EPISODE, p) ?? split(x, CHAPTER, p)
        if (r?.title) return out({ kind: 'anime', title: r.title, number: num(r.m[1]), label: r.label, via: 'video' })
      }
      return null
    }
    const kind = p.textLength > 3500 ? 'novel' : 'manga'
    for (const x of texts) {
      const r = split(x, CHAPTER, p)
      if (r?.title) return out({ kind, title: r.title, number: num(r.m[1]), label: r.label, via: 'read' })
    }
    const u = URL_CHAPTER.exec(new URL(p.url).pathname)
    if (u) {
      const title = strip(parts(p.ogTitle || p.title, p)[0] ?? '')
      if (title) return out({ kind, title, number: num(u[2] ? `${u[1]}.${u[2]}` : u[1]), via: 'read' })
    }
    return null
  }
})()

/** Junta de la página solo lo que necesita `voyenDetect`. */
globalThis.voyenCollect = () => {
  const q = s => document.querySelector(s),
    txt = s => q(s)?.textContent?.trim() ?? '',
    meta = n => q(`meta[property="${n}"],meta[name="${n}"]`)?.content ?? ''
  const video = [...document.querySelectorAll('video')]
    .filter(v => v.duration > 60)
    .sort((a, b) => b.clientWidth - a.clientWidth)[0]
  const jsonld = [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap(s => {
    try {
      return JSON.parse(s.textContent)
    } catch {
      return []
    }
  })
  const body = q('article,main,#content') ?? document.body
  return {
    url: location.href,
    title: document.title,
    h1: txt('h1'),
    ogTitle: meta('og:title'),
    siteName: meta('og:site_name'),
    jsonld,
    video: !!video || !!q('iframe[allowfullscreen][src*="embed"]'),
    textLength: (body?.innerText ?? '').length,
    yt: {
      channel: txt(
        'ytd-watch-metadata ytd-channel-name a, ytd-reel-video-renderer[is-active] ytd-channel-name a, .ytReelChannelBarViewModelChannelName',
      ),
      title: txt('ytd-watch-metadata h1') || document.title.replace(/ - YouTube$/, ''),
    },
    netflix: {
      title: txt('[data-uia="video-title"] h4') || txt('[data-uia="video-title"]'),
      episode: txt('[data-uia="video-title"] span:nth-of-type(1)'),
      label: txt('[data-uia="video-title"] span:nth-of-type(2)'),
    },
  }
}
