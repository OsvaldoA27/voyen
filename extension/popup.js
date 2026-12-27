const $ = s => document.querySelector(s),
  say = t => {
    $('#status').textContent = t
  }
const RESULT = {
  logged: r => (r.count > 1 ? `Anotados ${r.count} en ${r.title}` : `Anotado en ${r.title}`),
  duplicate: () => 'Ya lo tenías anotado',
  pending: () => 'Guardado. Confírmalo en Voyen',
  ignored: () => 'Está en tu lista de ignorados',
  queued: r => `Se enviará después. ${r.error}`,
}
let found = {},
  episodes = [],
  pages = null,
  tab
const at = (season, number) => (season != null ? `T${season} E${number}` : `E${number}`)
/** De una lista de episodios a tramos seguidos: 1, 2, 3 y 7 son "1 a 3" y "7". */
const runs = list => {
  const out = []
  for (const e of [...list].sort((a, b) => (a.season ?? 0) - (b.season ?? 0) || a.number - b.number)) {
    const last = out.at(-1)
    if (last && last.season === e.season && last.number + 1 === e.number) last.number = e.number
    else out.push({ season: e.season, from: e.number, number: e.number })
  }
  return out
}
const send = data => chrome.runtime.sendMessage({ type: 'capture', tabId: tab.id, data })
const report = r => say(r.error && r.status !== 'queued' ? r.error : RESULT[r.status](r))

/** Pregunta a Voyen dónde vas y ofrece anotar juntos los que el sitio marca como vistos y te faltan. */
async function compare() {
  const f = $('#log'),
    { server, token } = await chrome.storage.local.get({ server: '', token: '' }),
    watched = episodes.filter(e => e.watched)
  let r
  try {
    const res = await fetch(`${server}/api/captures/check`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({
        kind: f.kind.value,
        title: f.title.value.trim(),
        season: f.season.value === '' ? undefined : Number(f.season.value),
        episodes: watched.map(({ season, number }) => ({ season, number })),
      }),
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return
    r = await res.json()
    $('#update').hidden = !r.extension || r.extension === chrome.runtime.getManifest().version
    $('#update').onclick = () => chrome.tabs.create({ url: `${server}/ajustes?ver=conexiones` })
  } catch {
    return // Sin conexión el registro a mano sigue sirviendo.
  }
  if (r.work && pages)
    void chrome.runtime.sendMessage({
      type: 'pages',
      data: { ...pages, kind: r.work.kind, title: f.title.value.trim() },
    })
  if (r.work) {
    f.kind.value = r.work.kind
    $('#hint').textContent = r.work.number
      ? `En tu Voyen vas en ${at(r.work.season, r.work.number)}.`
      : 'Está en tu Voyen, sin episodios anotados.'
  } else
    $('#hint').textContent = 'No está en tu biblioteca con ese nombre. Lo que registres te esperará en Por confirmar.'
  const left = runs(r.missing),
    n = r.missing.length
  $('#seen').hidden = !n
  $('#save').classList.toggle('main', !n)
  if (!n) return
  $('#seen-title').textContent = n === 1 ? 'Te falta 1 que aquí sale visto' : `Te faltan ${n} que aquí salen vistos`
  $('#seen-list').textContent =
    left.map(x => at(x.season, x.from) + (x.from === x.number ? '' : ` a E${x.number}`)).join(', ') +
    '. Se guardan sin fecha.'
  const b = $('#seen button')
  b.textContent = n === 1 ? 'Anotarlo' : `Anotar los ${n}`
  b.onclick = async () => {
    b.disabled = true
    say('Enviando')
    let last,
      count = 0
    for (const x of left) {
      last = await send({
        ...found,
        via: undefined,
        label: undefined,
        title: f.title.value.trim(),
        kind: f.kind.value,
        season: x.season ?? undefined,
        numberFrom: x.from === x.number ? undefined : x.from,
        number: x.number,
        at: null,
      })
      if (last.error && last.status !== 'queued') break
      count += last.count ?? 0
    }
    b.disabled = false
    report({ ...last, count })
    // Queda listo el que sigue: repetir el último lo contaría como visto otra vez.
    if (
      !last.error &&
      left.some(x => x.season === (Number(f.season.value) || null) && x.number >= Number(f.number.value))
    )
      f.number.value = left.at(-1).number + 1
    if (last.status === 'logged') await compare()
    else if (!last.error) $('#seen').hidden = true
  }
}

/** Un solo permiso para todas, en vez de repetirlo sitio por sitio. */
async function everywhere() {
  const origins = Object.values(voyenSites).flat()
  $('#platforms').textContent = Object.keys(voyenSites).join(', ') + '. YouTube va aparte.'
  $('#all').checked = await chrome.permissions.contains({ origins })
  $('#platforms').hidden = $('#all').checked
  $('#all').onchange = async e => {
    const on = e.target.checked
    // La ventana de permiso puede cerrar esta: lo que sigue lo termina background.js.
    e.target.checked = on
      ? await chrome.permissions.request({ origins })
      : !(await chrome.permissions.remove({ origins }))
    if (on && e.target.checked) say('Listo. Se anota al terminar de ver o leer')
    if (!on) say('Ya no se registra solo en las plataformas')
    if (tab?.url?.startsWith('http'))
      $('#auto').checked = await chrome.permissions.contains({
        origins: [new URL(tab.url).origin.replace(/:\d+$/, '') + '/*'],
      })
  }
}

async function start() {
  const { server, token } = await chrome.storage.local.get({ server: '', token: '' })
  $('#connect').hidden = !!(server && token)
  $('#log').hidden = $('#change').hidden = $('#everywhere').hidden = !(server && token)
  $('#connect').server.value = server || 'http://localhost:4747'
  if (!server || !token) return
  void everywhere()
  ;[tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  // Un enlace compartido de cualquier Voyen se abre en el tuyo, donde se revisa antes de agregar.
  if (/\/c\/[^/]*[a-f0-9]{24}$/.test(tab.url?.split(/[?#]/)[0] ?? '')) {
    $('#log').hidden = true
    $('#receive').hidden = false
    $('#receive').onclick = () =>
      chrome.tabs.create({ url: `${server}/recibir?de=${encodeURIComponent(tab.url.split(/[?#]/)[0])}` })
    return
  }
  let r
  try {
    const target = { tabId: tab.id }
    await chrome.scripting.executeScript({ target, files: ['detect.js'] })
    ;[{ result: r }] = await chrome.scripting.executeScript({
      target,
      func: () => {
        const p = voyenCollect(),
          d = voyenDetect(p),
          s = d ? null : voyenSeries({ ...p, ...voyenEpisodes() })
        if (s) voyenMemory.save(s)
        return { d: d ?? s, pages: s && voyenPages(s), title: p.h1 || p.title, siteName: p.siteName }
      },
    })
  } catch {
    $('#log').hidden = true
    return say('Esta página no se puede leer')
  }
  ;({ episodes = [], ...found } = r.d ?? {})
  pages = r.pages
  const f = $('#log'),
    u = new URL(tab.url),
    origins = [`${u.protocol}//${u.hostname}/*`]
  $('#hint').textContent = !r.d
    ? 'No reconocí qué es. Complétalo y regístralo.'
    : found.number == null && /^(tv|anime)$/.test(found.kind)
      ? 'Reconocí la serie. Dime qué episodio.'
      : 'Esto encontré. Corrige lo que haga falta.'
  f.title.value = found.title ?? r.title ?? ''
  f.kind.value = found.kind ?? 'video'
  f.season.value = found.season ?? ''
  f.number.value = found.number ?? ''
  if (!r.d) found = { platform: r.siteName || u.hostname.replace(/^www\./, ''), url: tab.url }
  const upTo = () =>
    ($('#before').hidden = !(Number(f.number.value) > 1 && /^(tv|anime|manga|novel)$/.test(f.kind.value)))
  f.addEventListener('input', upTo)
  upTo()
  if (r.d) void compare().then(upTo)
  $('#site').textContent = u.hostname
  $('#auto').checked = await chrome.permissions.contains({ origins })
  $('#auto').onchange = async e => {
    if (e.target.checked) {
      e.target.checked = await chrome.permissions.request({ origins })
      if (e.target.checked) say('Listo. Se anota al terminar de ver o leer')
    } else {
      // Puede venir del permiso de todas las plataformas: se quita el que cubra este sitio.
      const all = (await chrome.permissions.getAll()).origins ?? []
      await chrome.permissions.remove({ origins: all.filter(o => voyenCovers(o, u.hostname)) })
      say('Ya no se registra solo en este sitio')
    }
    void everywhere()
  }
}
$('#log').onsubmit = async e => {
  e.preventDefault()
  const f = e.target,
    n = v => (v === '' ? undefined : Number(v)),
    { via, ...rest } = found
  say('Enviando')
  const data = {
    ...rest,
    title: f.title.value.trim(),
    kind: f.kind.value,
    season: n(f.season.value),
    number: n(f.number.value),
  }
  let before = 0
  if (!$('#before').hidden && f.before.checked) {
    // Los anteriores no tienen fecha conocida; el que se registra es de hoy.
    const p = await send({ ...data, label: undefined, numberFrom: 1, number: Math.ceil(data.number) - 1, at: null })
    if (p.error && p.status !== 'queued') return report(p)
    before = p.count ?? 0
  }
  const r = await send(data)
  report(r.status === 'logged' ? { ...r, count: before + 1 } : r)
  if (r.status === 'logged') compare()
}
$('#connect').onsubmit = async e => {
  e.preventDefault()
  const f = e.target,
    u = new URL(f.server.value),
    token = f.token.value.trim()
  if (!(await chrome.permissions.request({ origins: [`${u.protocol}//${u.hostname}/*`] })))
    return say('Sin ese permiso no puedo hablar con Voyen')
  try {
    const r = await fetch(`${u.origin}/api/facets`, { headers: { authorization: `Bearer ${token}` } })
    if (!r.ok) throw new Error(r.status === 401 ? 'El acceso no es válido' : `Voyen respondió ${r.status}`)
  } catch (x) {
    return say(x.message === 'Failed to fetch' ? 'No encuentro Voyen en esa dirección' : x.message)
  }
  await chrome.storage.local.set({ server: u.origin, token })
  await chrome.runtime.sendMessage({ type: 'connected' })
  say('Conectado')
  start()
}
$('#change').onclick = () => {
  $('#connect').hidden = false
  $('#log').hidden = true
  $('#everywhere').hidden = true
  $('#change').hidden = true
}
start()
