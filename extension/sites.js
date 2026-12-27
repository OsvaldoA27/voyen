// Sitios que se autorizan juntos, con una sola ventana de permiso.
// YouTube no está: anotaría cada video que se abra. Se activa aparte, desde su página.
globalThis.voyenSites = {
  Netflix: ['https://*.netflix.com/*'],
  Crunchyroll: ['https://*.crunchyroll.com/*'],
  'HBO Max': ['https://*.hbomax.com/*', 'https://*.max.com/*'],
  'Disney+': ['https://*.disneyplus.com/*'],
  'Prime Video': ['https://*.primevideo.com/*'],
  'Apple TV': ['https://tv.apple.com/*'],
  'Paramount+': ['https://*.paramountplus.com/*'],
  ViX: ['https://*.vix.com/*'],
  MUBI: ['https://*.mubi.com/*'],
  Hulu: ['https://*.hulu.com/*'],
  Peacock: ['https://*.peacocktv.com/*'],
  WEBTOON: ['https://*.webtoons.com/*'],
  MangaDex: ['https://*.mangadex.org/*'],
  'MANGA Plus': ['https://mangaplus.shueisha.co.jp/*'],
}
/** Si un permiso como `https://*.netflix.com/*` cubre a `www.netflix.com`. */
globalThis.voyenCovers = (origin, host) => {
  const h = /^[^:]+:\/\/([^/]+)\//.exec(origin)?.[1] ?? ''
  return h.startsWith('*.') ? host === h.slice(2) || host.endsWith(h.slice(1)) : h === host
}
