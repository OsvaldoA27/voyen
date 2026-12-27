const $ = s => document.querySelector(s),
  say = t => {
    $('#status').textContent = t
  }
const RESULT = {
  logged: r => `Anotado en ${r.title}`,
  duplicate: () => 'Ya estaba registrado hoy',
  pending: () => 'Guardado. Confírmalo en Voyen',
  ignored: () => 'Está en tu lista de ignorados',
  queued: r => `Se enviará después. ${r.error}`,
}
let found = {},
  tab

async function start() {
  const { server, token } = await chrome.storage.local.get({ server: '', token: '' })
  $('#connect').hidden = !!(server && token)
  $('#log').hidden = $('#change').hidden = !(server && token)
  $('#connect').server.value = server || 'http://localhost:4747'
  if (!server || !token) return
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
        const p = voyenCollect()
        return { d: voyenDetect(p), title: p.h1 || p.title, siteName: p.siteName }
      },
    })
  } catch {
    $('#log').hidden = true
    return say('Esta página no se puede leer')
  }
  found = r.d ?? {}
  const f = $('#log'),
    u = new URL(tab.url),
    origins = [`${u.protocol}//${u.hostname}/*`]
  $('#hint').textContent = r.d
    ? 'Esto encontré. Corrige lo que haga falta.'
    : 'No reconocí el capítulo. Complétalo y regístralo.'
  f.title.value = found.title ?? r.title ?? ''
  f.kind.value = found.kind ?? 'video'
  f.season.value = found.season ?? ''
  f.number.value = found.number ?? ''
  if (!r.d) found = { platform: r.siteName || u.hostname.replace(/^www\./, ''), url: tab.url }
  $('#site').textContent = u.hostname
  $('#auto').checked = await chrome.permissions.contains({ origins })
  $('#auto').onchange = async e => {
    if (e.target.checked) {
      e.target.checked = await chrome.permissions.request({ origins })
      if (e.target.checked) {
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['detect.js', 'content.js'] })
        say('Listo. Se anota al terminar de ver o leer')
      }
    } else {
      await chrome.permissions.remove({ origins })
      say('Ya no se registra solo en este sitio')
    }
  }
}
$('#log').onsubmit = async e => {
  e.preventDefault()
  const f = e.target,
    n = v => (v === '' ? undefined : Number(v)),
    { via, ...rest } = found
  say('Enviando')
  const r = await chrome.runtime.sendMessage({
    type: 'capture',
    tabId: tab.id,
    data: {
      ...rest,
      title: f.title.value.trim(),
      kind: f.kind.value,
      season: n(f.season.value),
      number: n(f.number.value),
    },
  })
  say(r.error && r.status !== 'queued' ? r.error : RESULT[r.status](r))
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
  $('#change').hidden = true
}
start()
