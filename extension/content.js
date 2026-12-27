// Vigila la página y avisa cuando ya se vio o leyó lo suficiente. De la página de una serie manda a dónde lleva cada episodio.
;(() => {
  if (globalThis.voyenWatching) return
  globalThis.voyenWatching = true
  // Reproductores que retiran el título al ocultar los controles: se conserva la última detección buena.
  let url = '',
    sent = false,
    seen = 0,
    watched = 0,
    found = null,
    listed = ''
  const timer = setInterval(() => {
    if (!chrome.runtime?.id) return clearInterval(timer) // la extensión se actualizó
    if (location.href !== url) {
      url = location.href
      sent = false
      seen = watched = 0
      found = null
    }
    if (sent) return
    if (!document.hidden) seen += 2
    const v = [...document.querySelectorAll('video')]
      .filter(v => v.duration > 60)
      .sort((a, b) => b.clientWidth - a.clientWidth)[0]
    // Cuenta reproducción real, no la posición: adelantar un video no es verlo.
    if (v && !v.paused && !v.ended) watched += 2 * v.playbackRate
    // Los sitios de una sola página cambian el título después que la dirección.
    if (seen >= 4 && seen % 4 === 0) {
      const p = voyenCollect()
      found = voyenDetect(p) ?? found
      // En la página de la serie no hay nada que anotar, pero su lista dirá qué se abrió después.
      if (!found && seen % 8 === 0) {
        const s = voyenSeries({ ...p, ...voyenEpisodes() })
        if (s) voyenMemory.save(s)
        const pages = s && voyenPages(s),
          key = pages && JSON.stringify(pages)
        if (pages && key !== listed) {
          listed = key
          chrome.runtime.sendMessage({ type: 'pages', data: pages })
        }
      }
    }
    if (!found) return
    const read = (scrollY + innerHeight) / document.documentElement.scrollHeight
    // ponytail: videos dentro de un iframe de otro dominio no se ven desde aquí; se registran desde el botón.
    const done =
      found.via === 'video'
        ? v && Number.isFinite(v.duration) && watched >= v.duration * 0.6
        : seen >= 20 && read >= 0.7
    if (done) {
      sent = true
      const { via, ...data } = found
      chrome.runtime.sendMessage({
        type: 'capture',
        data: { ...data, ...(via === 'video' && v ? { minutes: Math.round(watched / 6) / 10 } : {}) },
      })
    }
  }, 2000)
})()
