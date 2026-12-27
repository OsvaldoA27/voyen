const get = () => chrome.storage.local.get({ server: '', token: '', queue: [] })
const badge = (text, color, tabId) => {
  chrome.action.setBadgeBackgroundColor({ color, tabId })
  chrome.action.setBadgeText({ text, tabId })
}

async function send(data, path = '/api/captures') {
  const { server, token } = await get()
  if (!server || !token) throw new Error('Falta conectar con Voyen')
  const r = await fetch(server + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ ...data, source: 'extension' }),
    signal: AbortSignal.timeout(15000),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(j.error || `Voyen respondió ${r.status}`), { status: r.status })
  return j
}
// Las escrituras de la cola van en fila para que dos avisos juntos no se pisen.
let lock = Promise.resolve()
const queue = f =>
  (lock = lock
    .then(async () => {
      const { queue } = await get()
      await chrome.storage.local.set({ queue: await f(queue) })
    })
    .catch(console.error))

async function capture(data, tabId) {
  data = { at: new Date().toISOString(), ...data }
  try {
    const r = await send(data)
    badge(r.status === 'pending' ? '?' : 'OK', r.status === 'pending' ? '#6b6b70' : '#D6006F', tabId)
    return r
  } catch (e) {
    if (e.status >= 400 && e.status < 500 && e.status !== 401) {
      badge('!', '#c42121', tabId)
      throw e
    }
    await queue(q => [...q, data].slice(-500))
    badge('...', '#6b6b70', tabId)
    return { status: 'queued', error: e.message }
  }
}
const flush = () =>
  queue(async q => {
    const left = []
    let down = false
    for (const d of q) {
      if (down) {
        left.push(d)
        continue
      }
      try {
        await send(d)
      } catch (e) {
        if (!(e.status >= 400 && e.status < 500 && e.status !== 401)) {
          left.push(d)
          down = true
        }
      }
    }
    return left
  })

/** El script corre únicamente en los sitios autorizados, nunca en el propio Voyen. */
async function sync() {
  const { server } = await get(),
    { origins = [] } = await chrome.permissions.getAll()
  const mine = server ? `${new URL(server).protocol}//${new URL(server).hostname}/*` : '',
    matches = origins.filter(o => o !== mine)
  await chrome.scripting.unregisterContentScripts({ ids: ['voyen'] }).catch(() => {})
  if (matches.length)
    await chrome.scripting.registerContentScripts([
      { id: 'voyen', js: ['detect.js', 'content.js'], matches, runAt: 'document_idle' },
    ])
}
chrome.runtime.onInstalled.addListener(() => {
  sync()
  chrome.alarms.create('flush', { periodInMinutes: 5 })
})
chrome.runtime.onStartup.addListener(() => {
  sync()
  flush()
})
chrome.permissions.onAdded.addListener(async p => {
  await sync()
  // Las pestañas ya abiertas empiezan sin recargar. Repetirlo no hace nada: content.js se protege solo.
  const { server } = await get(),
    mine = server ? new URL(server).host : ''
  for (const t of await chrome.tabs.query({ url: p.origins ?? [] }))
    if (new URL(t.url).host !== mine)
      chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['detect.js', 'content.js'] }).catch(() => {})
})
chrome.permissions.onRemoved.addListener(sync)
chrome.alarms.onAlarm.addListener(flush)
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return
  if (m.type === 'capture') {
    capture(m.data, sender.tab?.id ?? m.tabId).then(reply, e => reply({ error: e.message }))
    return true
  }
  if (m.type === 'pages') {
    // Si falla no se guarda para después: la próxima visita a la serie lo manda otra vez.
    send(m.data, '/api/captures/pages').then(reply, () => reply({ saved: 0 }))
    return true
  }
  if (m.type === 'connected') {
    sync()
      .then(flush)
      .then(() => reply(true))
    return true
  }
})
