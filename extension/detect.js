// Reconoce qué obra y qué capítulo hay en una página. Funciones puras sobre datos simples para poder probarlas sin navegador.
;(() => {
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
  const ANIME = /anime|crunchyroll/i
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
      .split(/\s+[|»·•–—-]\s+/)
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

  globalThis.voyenDetect = p => {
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

    const animeSite = ANIME.test(h)
    // El reproductor rara vez dice qué capítulo es, pero la lista de la serie, de donde se abrió, sí lo decía.
    if (p.known && p.video) return out({ ...p.known, via: 'video' })
    const ep = ld(p, 'TVEpisode', 'Episode')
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

  /** La página de una serie, con su lista de episodios. `watched` es lo que marca el propio sitio. */
  globalThis.voyenSeries = p => {
    const list = p.episodes ?? [],
      h = host(p.url)
    if (h === 'youtube.com' || (!p.resume && list.length < 2)) return null
    // Una receta o un índice también van numerados: hace falta algo que diga que es una serie.
    const show = ld(p, 'TVSeries', 'TVSeason')
    if (!p.resume && !show && !list.some(e => e.sure)) return null
    const named = [show?.partOfSeries?.name ?? show?.name, p.h1]
        .map(clean)
        .find(x => x && !EPISODE.test(x) && parts(x, p).length),
      title = named || strip(parts(p.ogTitle || p.title, p)[0] ?? '')
    if (!title) return null
    const last = list.filter(e => e.watched).at(-1),
      // El botón puede hablar de la temporada 3 mientras la lista enseña la 1: manda la que se está viendo.
      resume =
        !list.length || p.resume?.season == null || list.some(e => e.season === p.resume.season) ? p.resume : null,
      season = resume?.season ?? last?.season ?? list[0]?.season ?? null,
      episodes = list.filter(e => (e.season ?? season) === season).map(e => ({ ...e, season }))
    return {
      kind: ANIME.test(h) ? 'anime' : 'tv',
      title,
      platform: p.siteName || h,
      url: p.url,
      season,
      number: resume?.number ?? last?.number ?? null,
      episodes,
    }
  }
})()

/**
 * Lee la lista de episodios por lo que se ve escrito, no por las clases de cada sitio: cambian cada mes y el texto no.
 */
globalThis.voyenEpisodes = () => {
  const LINE = [
      /^[ST](\d{1,3})\s*[:.,-]?\s*E(\d{1,4})\b\s*[-–—:.·|]?\s*(.*)$/i,
      /^(\d{1,2})x(\d{2,3})\b\s*[-–—:.·|]?\s*(.*)$/,
      /^()(?:E|Ep\.?|Episodio|Episode)\s*(\d{1,4})\b\s*[-–—:.·|]?\s*(.*)$/i,
      /^()(\d{1,4})\.\s+(\S.*)$/,
    ],
    SEASON = /(?:^|\s)(?:temporada|season)\s*(\d{1,3})$/i,
    RESUME =
      /^(?:ver|reproducir|continuar|reanudar|seguir|comenzar|empezar|volver|watch|play|resume|continue|start|rewatch)\b[^\d]*?(?:[ST](\d{1,3})\s*[:.,-]?\s*)?E(\d{1,4})\b/i,
    WATCHED = /^(?:ya )?(?:visto|watched)$/i,
    line = s => (s ?? '').replace(/\s+/g, ' ').trim(),
    shown = e => e.getClientRects().length > 0
  let season = null,
    resume = null
  const hits = []
  // En orden de lectura: cada episodio es de la última temporada nombrada antes que él.
  for (const e of document.querySelectorAll('a,button,select,h1,h2,h3,h4,h5,h6,p,span,div,[role=button]')) {
    if (e.closest('[role=option],[role^=menuitem],[aria-selected=false]')) continue
    const t =
      e.tagName === 'SELECT'
        ? line(e.selectedOptions[0]?.textContent)
        : e.textContent.length < 300
          ? line(e.textContent)
          : ''
    if (!t || !shown(e)) continue
    const s = t.length < 90 && SEASON.exec(t)
    if (s) {
      season = +s[1]
      continue
    }
    const r = !resume && t.length < 60 && RESUME.exec(t)
    if (r) {
      resume = { season: r[1] ? +r[1] : null, number: +r[2] }
      continue
    }
    const i = LINE.findIndex(x => x.test(t))
    if (i < 0) continue
    const m = LINE[i].exec(t)
    // "E171 - Título" envuelto en varias etiquetas: gana la de más adentro, que trae solo el título.
    const same = hits.at(-1)
    const hit = { e, season: m[1] ? +m[1] : season, number: +m[2], title: line(m[3]).slice(0, 200), named: i < 3 }
    if (same && same.e.contains(e)) {
      hit.title ||= same.title
      hits.pop()
    }
    hits.push(hit)
  }
  const nodes = hits.map(x => x.e),
    out = new Map()
  for (const x of hits) {
    // La tarjeta: lo más grande que lo contiene sin alcanzar otro episodio.
    let card = x.e
    for (let i = 0; i < 8 && card.parentElement && card.parentElement !== document.body; i++) {
      if (nodes.some(n => n !== x.e && card.parentElement.contains(n))) break
      card = card.parentElement
    }
    const link = x.e.closest('a[href]') ?? card.querySelector('a[href]'),
      href = link && new URL(link.href, location.href)
    const bar = [...card.querySelectorAll('[role=progressbar],progress,[style*="width"],[style*="scaleX"]')].map(b => {
      if (b.tagName === 'PROGRESS') return b.position
      const now = b.getAttribute('aria-valuenow'),
        style = b.getAttribute('style') ?? ''
      if (now != null) return +now / (+b.getAttribute('aria-valuemax') || 100)
      const w = /(?:^|[;\s])width:\s*([\d.]+)%/.exec(style),
        s = /scaleX\(([\d.]+)\)/.exec(style)
      return b.clientHeight > 0 && b.clientHeight <= 12 ? (w ? +w[1] / 100 : s ? +s[1] : 0) : 0
    })
    const watched =
      [...card.querySelectorAll('*')].some(
        n =>
          (!n.childElementCount && WATCHED.test(line(n.textContent))) ||
          WATCHED.test(line(n.getAttribute('aria-label'))),
      ) || Math.max(0, ...bar) >= 0.9
    const key = `${x.season}:${x.number}`,
      old = out.get(key)
    out.set(key, {
      season: x.season,
      number: x.number,
      title: old?.title || x.title,
      path: old?.path ?? (href?.origin === location.origin ? href.pathname : null),
      watched: !!old?.watched || watched,
      sure: x.named || x.season != null || /\/(?:watch|video|play|episod)/i.test(href?.pathname ?? ''),
    })
  }
  return { resume, episodes: [...out.values()].slice(0, 3000) }
}

/** A dónde lleva cada episodio de la lista, para que Voyen los abra directo. Nulo si no trae enlaces. */
globalThis.voyenPages = s => {
  const { origin } = new URL(s.url),
    episodes = s.episodes
      .filter(e => e.path)
      .map(e => ({ season: e.season ?? undefined, number: e.number, url: origin + e.path }))
  // Si todos llevan al mismo lugar no es la página de cada uno, sino un botón repetido.
  if (!episodes.length || (episodes.length > 1 && new Set(episodes.map(e => e.url)).size === 1)) return null
  return { kind: s.kind, title: s.title, platform: s.platform, season: s.season ?? undefined, url: s.url, episodes }
}

/** Lo que decía la lista de la serie sobre la dirección actual. Vive en la pestaña y se borra al cerrarla. */
globalThis.voyenMemory = {
  get(path) {
    try {
      return JSON.parse(sessionStorage.getItem('voyen') ?? '{}')[path]
    } catch {}
  },
  save(s) {
    const all = s.episodes
      .filter(e => e.path && e.path !== location.pathname)
      .map(e => [
        e.path,
        { kind: s.kind, title: s.title, season: e.season, number: e.number, label: e.title, platform: s.platform },
      ])
    try {
      const old = Object.entries(JSON.parse(sessionStorage.getItem('voyen') ?? '{}'))
      if (all.length) sessionStorage.setItem('voyen', JSON.stringify(Object.fromEntries([...old, ...all].slice(-3000))))
    } catch {} // El sitio puede tenerlo lleno o prohibido.
  },
}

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
    known: voyenMemory.get(location.pathname),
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
