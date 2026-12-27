import { chromium, expect, test } from '@playwright/test'
import { createServer } from 'node:http'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'

// La ventana de permisos de Chrome no se puede pulsar desde una prueba: se usa una copia con el permiso ya dado.
test('la extensión registra un capítulo al leerlo y permite hacerlo a mano', async () => {
  test.setTimeout(90_000)
  const site = createServer((q, r) => {
    r.setHeader('content-type', 'text/html; charset=utf-8')
    r.end(`<title>Berserk - Capítulo ${q.url!.slice(1)}</title><h1>Berserk</h1><div style="height:3000px"></div>`)
  })
  await new Promise<void>(ok => site.listen(0, '127.0.0.1', ok))
  const url = `http://127.0.0.1:${(site.address() as AddressInfo).port}`,
    base = 'http://127.0.0.1:4798'
  const dir = mkdtempSync(join(tmpdir(), 'voyen-ext-')),
    ext = join(dir, 'voyen-extension')
  // La misma que se descarga desde Ajustes.
  execFileSync('unzip', ['-q', 'dist/voyen-extension.zip', '-d', dir])
  const m = JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8'))
  m.host_permissions = ['http://127.0.0.1/*']
  writeFileSync(join(ext, 'manifest.json'), JSON.stringify(m))
  const c = await chromium.launchPersistentContext(join(dir, 'profile'), {
    channel: 'chromium',
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  })
  try {
    const st = await (await c.request.get(`${base}/api/state`)).json(),
      cred = { username: 'prueba', password: 'clave-larga-123' }
    expect((await c.request.post(`${base}/api/${st.setup ? 'setup' : 'login'}`, { data: cred })).ok()).toBe(true)
    const { token } = await (await c.request.post(`${base}/api/tokens`, { data: { name: 'ext' } })).json()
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
