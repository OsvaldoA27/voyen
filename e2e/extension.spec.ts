import { chromium, expect, test, type BrowserContext } from '@playwright/test'
import { createServer } from 'node:http'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'

const base = 'http://127.0.0.1:4798'
async function launch() {
  const dir = mkdtempSync(join(tmpdir(), 'voyen-ext-')),
    ext = join(dir, 'voyen-extension')
  // La misma que se descarga desde Ajustes.
  execFileSync('unzip', ['-q', 'dist/voyen-extension.zip', '-d', dir])
  const m = JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8'))
  m.version = '0.0.1' // Una copia vieja: debe avisar que hay otra.
  m.host_permissions = ['http://127.0.0.1/*']
  writeFileSync(join(ext, 'manifest.json'), JSON.stringify(m))
  return chromium.launchPersistentContext(join(dir, 'profile'), {
    channel: 'chromium',
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  })
}
async function signIn(c: BrowserContext): Promise<string> {
  const st = await (await c.request.get(`${base}/api/state`)).json(),
    cred = { username: 'prueba', password: 'clave-larga-123' }
  expect((await c.request.post(`${base}/api/${st.setup ? 'setup' : 'login'}`, { data: cred })).ok()).toBe(true)
  return (await (await c.request.post(`${base}/api/tokens`, { data: { name: 'ext' } })).json()).token
}

// La ventana de permisos de Chrome no se puede pulsar desde una prueba: se usa una copia con el permiso ya dado.
test('la extensión registra un capítulo al leerlo y permite hacerlo a mano', async () => {
  test.setTimeout(90_000)
  const site = createServer((q, r) => {
    r.setHeader('content-type', 'text/html; charset=utf-8')
    r.end(
      `<title>Berserk - Capítulo ${Number(q.url!.slice(1))}</title><h1>Berserk</h1><div style="height:3000px"></div>`,
    )
  })
  await new Promise<void>(ok => site.listen(0, '127.0.0.1', ok))
  const url = `http://127.0.0.1:${(site.address() as AddressInfo).port}`
  const c = await launch()
  try {
    const token = await signIn(c)
    await c.request.post(`${base}/api/works`, {
      data: { status: 'active', manual: { kind: 'manga', title: 'Berserk', total: 380 } },
    })
    const sw = c.serviceWorkers()[0] ?? (await c.waitForEvent('serviceworker'))
    await sw.evaluate(
      async ([server, token]) => {
        const ch = (globalThis as any).chrome
        await ch.storage.local.set({ server, token })
        await ch.scripting.registerContentScripts([
          { id: 'prueba', js: ['detect.js', 'content.js'], matches: ['http://127.0.0.1/*'] },
        ])
      },
      [base, token],
    )
    const last = async () => (await (await c.request.get(`${base}/api/history?q=Berserk`)).json()).items[0]?.number
    const p = await c.newPage()
    await p.goto(`${url}/12`)
    await p.waitForTimeout(6000)
    expect(await last()).toBeUndefined()
    await p.evaluate(() => scrollTo(0, 2600))
    await expect.poll(last, { timeout: 30_000 }).toBe(12)
    // Registro a mano desde el servicio, el mismo camino que usa el botón.
    const popup = await c.newPage()
    await popup.goto(`chrome-extension://${sw.url().split('/')[2]}/popup.html`)
    await expect(popup.locator('#status')).toHaveText('Esta página no se puede leer')
    expect(
      await popup.evaluate(() =>
        (globalThis as any).chrome.runtime.sendMessage({
          type: 'capture',
          data: { kind: 'manga', title: 'Berserk', number: 13 },
        }),
      ),
    ).toMatchObject({ status: 'logged' })
    expect(await last()).toBe(13)
    // Un enlace compartido no se anota: se abre en tu Voyen para revisarlo.
    const shared = `${url}/c/kurosawa-0123456789abcdef01234567`
    await p.goto(shared)
    const over = await c.newPage()
    // La ventanita real se abre sobre la pestaña; aquí se le dice cuál es.
    await over.addInitScript(url => {
      ;(globalThis as any).chrome.tabs.query = async () => [{ id: 1, url }]
    }, shared + '?x=1')
    await over.goto(popup.url())
    const opened = c.waitForEvent('page')
    await over.getByRole('button', { name: 'Abrir en mi Voyen' }).click()
    await expect.poll(async () => (await opened).url()).toBe(`${base}/recibir?de=${encodeURIComponent(shared)}`)
    await expect(over.locator('#log')).toBeHidden()
    // Sin conexión se guarda y se manda después.
    await sw.evaluate(() => (globalThis as any).chrome.storage.local.set({ server: 'http://127.0.0.1:9' }))
    expect(
      await popup.evaluate(() =>
        (globalThis as any).chrome.runtime.sendMessage({
          type: 'capture',
          data: { kind: 'manga', title: 'Berserk', number: 14 },
        }),
      ),
    ).toMatchObject({ status: 'queued' })
    await sw.evaluate(s => (globalThis as any).chrome.storage.local.set({ server: s }), base)
    await popup.evaluate(() => (globalThis as any).chrome.runtime.sendMessage({ type: 'connected' }))
    expect(await last()).toBe(14)
  } finally {
    await c.close()
    site.close()
  }
})

// Réplicas de lo que se ve en Crunchyroll y HBO Max: los sitios reales bloquean navegadores automáticos.
const card = (n: number, name: string, seen: boolean) =>
  `<div><a href="/watch/e${n}"><div style="height:80px"></div>${seen ? '<span>Visto</span>' : ''}</a>
  <small>BLACK CLOVER</small><h4><a href="/watch/e${n}">E${n} - ${name}</a></h4><p>ES-LA</p></div>`
const tile = (n: number, name: string, seen: number) =>
  `<a href="/video/watch/h${n}"><div style="height:80px"></div><div style="background:#333"><div style="height:4px;background:#fff;width:${seen}%"></div></div>
  <div><p><span>${n}. ${name}</span></p><p>13+ 20min 2026</p><p>Georgie y Mandy quedan atrapados en el fuego cruzado.</p></div></a>`
const style =
  '<style>body{background:#000;color:#fff;font-family:sans-serif}main{display:grid;grid-template-columns:repeat(6,1fr);gap:16px}</style>'
const PAGES: Record<string, string> = {
  '/crunchyroll': `<title>Black Clover - Crunchyroll</title>${style}<h1>Black Clover</h1><h4>Black Clover Temporada 2</h4><main>
    ${[171, 172, 173, 174, 175].map(n => card(n, 'Comienza la guerra', n < 175)).join('')}</main>`,
  '/hbo': `<title>Georgie &amp; Mandy's First Marriage • HBO Max</title><meta property="og:site_name" content="HBO Max">${style}
    <p>13+ 3 temporadas</p><button>Ver T3 E9</button><h3>T3 E9: Un Centro Comunitario</h3><button>Temporada 3</button>
    <main>${[4, 5, 6, 7, 8].map(n => tile(n, 'El Intervalo del Diablo', 98)).join('')}${tile(9, 'Un Centro Comunitario', 40)}${tile(10, 'El estreno', 0)}</main>
    <script>document.querySelector('main').onclick = e => { e.preventDefault(); location.href = e.target.closest('a').href }</script>`,
  // Un reproductor real de 80 segundos, a ocho veces la velocidad, que no dice qué episodio es.
  '/video/watch/h10': `<title>HBO Max</title>${style}<video src="/tono.wav" autoplay muted controls></video>
    <script>document.querySelector('video').playbackRate = 8</script>`,
}
const wav = () => {
  const n = 8000 * 80,
    b = Buffer.alloc(44 + n, 128)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + n, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(8000, 24)
  b.writeUInt32LE(8000, 28)
  b.writeUInt16LE(1, 32)
  b.writeUInt16LE(8, 34)
  b.write('data', 36)
  b.writeUInt32LE(n, 40)
  return b
}
test('en la página de una serie sabe dónde vas y anota juntos los que faltan', async () => {
  test.setTimeout(90_000)
  const site = createServer((q, r) => {
    if (q.url === '/tono.wav') return void r.setHeader('content-type', 'audio/wav').end(wav())
    r.setHeader('content-type', 'text/html; charset=utf-8')
    r.end(PAGES[q.url!] ?? '')
  })
  await new Promise<void>(ok => site.listen(0, '127.0.0.1', ok))
  const url = `http://127.0.0.1:${(site.address() as AddressInfo).port}`,
    c = await launch()
  try {
    const token = await signIn(c)
    await c.request.post(`${base}/api/works`, {
      data: { status: 'active', manual: { kind: 'tv', title: "Georgie & Mandy's First Marriage" } },
    })
    await c.request.post(`${base}/api/captures`, {
      data: { kind: 'tv', title: "Georgie & Mandy's First Marriage", season: 3, number: 5 },
    })
    const sw = c.serviceWorkers()[0] ?? (await c.waitForEvent('serviceworker'))
    await sw.evaluate(
      ([server, token]) => (globalThis as any).chrome.storage.local.set({ server, token }),
      [base, token],
    )
    const open = async (path: string) => {
      const p = await c.newPage()
      await p.goto(url + path)
      const id = await sw.evaluate(
        async u => (await (globalThis as any).chrome.tabs.query({ url: u + '*' })).at(-1).id,
        url + path,
      )
      const popup = await c.newPage()
      await popup.setViewportSize({ width: 352, height: 680 })
      await popup.addInitScript(
        ([id, url]) => {
          ;(globalThis as any).chrome.tabs.query = async () => [{ id, url }]
        },
        [id, url + path] as const,
      )
      await popup.goto(`chrome-extension://${sw.url().split('/')[2]}/popup.html`)
      return { p, popup }
    }

    const hbo = await open('/hbo')
    const f = hbo.popup.locator('#log')
    await expect(f.getByLabel('Título')).toHaveValue("Georgie & Mandy's First Marriage")
    await expect(f.getByLabel('Tipo')).toHaveValue('tv')
    await expect(f.getByLabel('Temporada')).toHaveValue('3')
    await expect(f.getByLabel('Número')).toHaveValue('9')
    await expect(hbo.popup.locator('#hint')).toHaveText('En tu Voyen vas en T3 E5.')
    await expect(hbo.popup.getByRole('button', { name: 'Hay una versión nueva de la extensión' })).toBeVisible()
    await expect(hbo.popup.locator('#seen-list')).toHaveText('T3 E4, T3 E6 a E8. Se guardan sin fecha.')
    await hbo.popup.screenshot({ path: 'test-results/extension-hbo.png' })
    await hbo.popup.getByRole('button', { name: 'Anotar los 4' }).click()
    await expect(hbo.popup.locator('#status')).toContainText('Anotados 4 en Georgie')
    await expect(hbo.popup.locator('#hint')).toHaveText('En tu Voyen vas en T3 E8.')
    await expect(hbo.popup.locator('#seen')).toBeHidden()
    await f.getByLabel('También los anteriores que falten').check()
    await f.getByRole('button', { name: 'Registrar' }).click()
    await expect(hbo.popup.locator('#status')).toContainText('Anotados 4 en Georgie')

    // De la misma lista aprendió a dónde lleva cada episodio: el botón de seguir va directo al 10.
    const work = async () => (await (await c.request.get(`${base}/api/library?q=Georgie`)).json()).items[0]
    await expect.poll(async () => (await work()).open).toEqual({ name: 'HBO Max', url: `${url}/video/watch/h10` })

    // El reproductor no dice qué se ve: lo sabe por la lista desde la que se abrió.
    await hbo.p.locator('main a').last().click()
    await hbo.p.waitForURL('**/video/watch/h10')
    await hbo.p.bringToFront()
    const last = async () =>
      (await (await c.request.get(`${base}/api/history?q=Georgie`)).json()).items.find((e: any) => e.number === 10)
    await expect.poll(last, { timeout: 30_000 }).toMatchObject({ season: 3, number: 10, platform: 'HBO Max' })

    const cr = await open('/crunchyroll')
    await expect(cr.popup.locator('#log').getByLabel('Número')).toHaveValue('174')
    await expect(cr.popup.locator('#hint')).toContainText('No está en tu biblioteca')
    await expect(cr.popup.locator('#seen-list')).toHaveText('T2 E171 a E174. Se guardan sin fecha.')
    // La ventana del navegador no se puede pulsar: se comprueba que se pide una vez, con todas juntas.
    await cr.popup.evaluate(() => {
      const w = globalThis as any
      w.asked = []
      w.chrome.permissions.request = async (x: any) => (w.asked.push(x.origins), true)
    })
    await cr.popup.getByLabel('Y en todas las plataformas').check()
    const asked = await cr.popup.evaluate(() => (globalThis as any).asked as string[][])
    expect(asked).toHaveLength(1)
    expect(asked[0]).toEqual(expect.arrayContaining(['https://*.netflix.com/*', 'https://*.crunchyroll.com/*']))
    await cr.popup.screenshot({ path: 'test-results/extension-crunchyroll.png' })
    await cr.popup.getByRole('button', { name: 'Anotar los 4' }).click()
    await expect(cr.popup.locator('#status')).toHaveText('Guardado. Confírmalo en Voyen')
    await expect(cr.popup.locator('#log').getByLabel('Número')).toHaveValue('175')
  } finally {
    await c.close()
    site.close()
  }
})
