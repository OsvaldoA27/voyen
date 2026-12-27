import { expect, test, type Page } from '@playwright/test'
import { skipGuides } from './helpers.ts'
import { AxeBuilder } from '@axe-core/playwright'

test.describe.configure({ mode: 'serial' })
const USER = 'prueba',
  PASS = 'clave-larga-123'
let page: Page
const errors: string[] = []
test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext({ serviceWorkers: 'block', locale: 'es-MX' })).newPage()
  await skipGuides(page)
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => {
    if (m.type() === 'error' && !/status of 40[14]|status of 422/.test(m.text())) errors.push(m.text())
  })
})
test.afterAll(() => expect(errors).toEqual([]))
const axe = async (name: string, on = page) => {
  await on.waitForTimeout(400) // la entrada de página baja la opacidad y falsea el contraste
  const r = await new AxeBuilder({ page: on }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect.soft(r.violations.map(v => `${name}: ${v.id} ${v.nodes.map(n => n.target).slice(0, 3)}`)).toEqual([])
}
const add = async (title: string, kind: string, total?: number) => {
  await page.goto('/buscar')
  await page.getByRole('button', { name: 'Agregar a mano' }).click()
  const d = page.getByRole('dialog')
  await d.getByLabel('Título').fill(title)
  await d.getByLabel('Tipo').selectOption(kind)
  if (total) await d.getByLabel('Total de').fill(String(total))
  await d.getByRole('button', { name: 'Agregar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
}

test('landing: demostración, tema, idioma y textos legales', async () => {
  await page.goto('/')
  const demo = page.locator('.try')
  await demo.getByRole('button', { name: 'Ya vi el episodio 7' }).click()
  await expect(demo.locator('.where')).toHaveText('Voy en el episodio 7')
  await demo.getByRole('button', { name: 'Libros' }).click()
  await expect(demo.locator('.where')).toHaveText('Voy en la página 132')
  await expect(page.getByRole('banner').getByRole('link', { name: 'GitHub' })).toHaveAttribute(
    'href',
    /^https:\/\/github\.com\//,
  )
  const tour = page.locator('.tour')
  await tour.getByRole('button', { name: /^Números/ }).click()
  await expect(tour.getByRole('img')).toHaveAttribute('src', /numeros-(dark|light)\.webp$/)
  expect(
    await tour.getByRole('img').evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth)),
  ).toBeGreaterThan(0)
  await page.getByRole('combobox', { name: 'Tema' }).selectOption('dark')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await axe('landing oscura')
  await page.getByLabel('Idioma').selectOption('en')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Always know where you left off')
  await page.getByLabel('Language').selectOption('es')
  // El botón del encabezado cambia lo mismo, de un toque.
  await page.getByRole('button', { name: 'Cambiar a tema claro' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('combobox', { name: 'Tema' })).toHaveValue('light')
  await page.getByRole('combobox', { name: 'Tema' }).selectOption('auto')
  for (const [link, title] of [
    ['Privacidad', 'Privacidad'],
    ['Términos de uso', 'Términos de uso'],
    ['Créditos y licencias', 'Créditos y licencias'],
  ]) {
    await page.getByRole('contentinfo').getByRole('link', { name: link }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
    await axe(title)
  }
  await expect(page.getByRole('link', { name: /TVmaze/ })).toBeVisible()
})
test('landing, alta de cuenta y estado vacío', async () => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sabe siempre en qué vas')
  await axe('landing')
  await page.getByRole('main').getByRole('link', { name: 'Crear cuenta' }).first().click()
  await axe('alta')
  await page.getByLabel('Usuario').fill(USER)
  await page.getByLabel(/^Contraseña/).fill(PASS)
  await page.getByRole('button', { name: 'Crear cuenta' }).click()
  await expect(page.getByRole('heading', { name: '¿En qué vas?' })).toBeVisible()
  await expect(page).toHaveURL('/')
})
test('manga: un toque anota, deshacer lo quita', async () => {
  await add('Vagabond', 'manga', 327)
  await page.getByRole('button', { name: 'Con detalles' }).click()
  const d = page.getByRole('dialog')
  await axe('registro')
  await d.getByLabel('Capítulo').fill('10')
  await d.getByLabel('Dónde').fill('Tomo')
  await d.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.locator('.where')).toHaveText('Voy en el capítulo 10')
  await page.goto('/')
  await page.getByRole('button', { name: 'Ya leí Cap. 11' }).click()
  await expect(page.locator('.lead .where')).toHaveText('Voy en el capítulo 11')
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(page.locator('.lead .where')).toHaveText('Voy en el capítulo 10')
})
test('libro por página, juego por tiempo y película', async () => {
  await add('Pedro Páramo', 'book', 124)
  await page.getByRole('button', { name: 'Anotar página' }).click()
  await page.getByRole('dialog').getByLabel('¿En qué página vas?').fill('62')
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
  await expect(page.locator('.where')).toHaveText('Voy en la página 62')
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50')
  await add('Hades', 'game')
  await page.getByRole('button', { name: 'Anotar sesión' }).click()
  await page.getByRole('dialog').getByLabel('Horas').fill('2')
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
  await expect(page.locator('.where')).toHaveText('Llevas 2 h')
  await add('Roma', 'movie')
  await page.getByRole('button', { name: 'Ya la vi' }).click()
  await expect(page.getByLabel('Estado')).toHaveValue('done')
})
test('calificar con teclado, abandonar con motivo y notas', async () => {
  const s = page.getByLabel('Calificación')
  await s.focus()
  for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowRight')
  await expect(s).toHaveValue('4.5')
  await page.getByLabel('Lo que quieras recordar').fill('Fotografía en 65 mm')
  await page.getByRole('button', { name: 'Guardar notas' }).click()
  await expect(page.getByText('Notas guardadas')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Calificación')).toHaveValue('4.5')
  await expect(page.getByLabel('Lo que quieras recordar')).toHaveValue('Fotografía en 65 mm')
  await axe('ficha')
  await add('The Witcher', 'tv', 8)
  await page.getByLabel('Estado').selectOption('dropped')
  await page.getByRole('dialog').getByLabel('Motivo').fill('Me aburrió')
  await page.getByRole('dialog').getByRole('button', { name: 'Abandonar' }).click()
  await expect(page.getByText('Lo dejaste porque: Me aburrió')).toBeVisible()
})
test('portada: gira a mano, se detiene y recuerda lo que miras', async () => {
  await page.goto('/')
  const lead = page.locator('.lead')
  await expect(lead.getByRole('button', { name: 'Detener el giro' })).toBeVisible()
  const first = await lead.getByRole('heading', { level: 2 }).textContent()
  await lead.getByRole('button', { name: 'Siguiente' }).click()
  await expect(lead.getByRole('heading', { level: 2 })).not.toHaveText(first!)
  await expect(lead.getByRole('button', { name: 'Girar solo' })).toBeVisible()
  await lead.getByRole('button', { name: 'Anterior' }).click()
  await expect(lead.getByRole('heading', { level: 2 })).toHaveText(first!)
})
test('historial largo por partes, episodio calificado y saga', async () => {
  await add('Serie larga', 'tv', 40)
  const id = page.url().split('/').pop()
  for (let n = 1; n <= 30; n++)
    await page.request.post(`/api/works/${id}/events`, {
      data: { season: 1, number: n, at: new Date(Date.UTC(2025, 0, n * 3)).toISOString(), platform: 'Netflix' },
    })
  await page.reload()
  await expect(page.locator('.log')).toHaveCount(12)
  await page.getByRole('button', { name: 'Ver más, quedan 18' }).click()
  await expect(page.locator('.log')).toHaveCount(30)
  await expect(page.getByRole('link', { name: 'Abrir en Netflix' })).toHaveAttribute(
    'href',
    /^https:\/\/www\.netflix\.com\/search/,
  )
  await page.getByRole('button', { name: 'Con detalles' }).click()
  const d = page.getByRole('dialog')
  await d.getByText('Más detalles').click()
  await d.getByLabel('Calificación').focus()
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight')
  await d.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.locator('.log').first()).toContainText('4 de 5')
  for (const w of ['Serie larga', 'The Witcher']) {
    await page.goto(`/biblioteca?q=${w}`)
    await page.locator('.tile', { hasText: w }).click()
    await page.getByRole('button', { name: 'Más opciones' }).click()
    await page.getByRole('button', { name: 'Editar ficha' }).click()
    await page.getByRole('dialog').getByLabel('Saga o franquicia').fill('Continente')
    await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await expect(page.locator('.related')).toContainText('Serie larga')
  await page.goto('/biblioteca')
  await page.getByRole('button', { name: 'Por saga' }).click()
  await expect(page.getByRole('heading', { name: 'Continente' })).toBeVisible()
  await page.getByRole('button', { name: 'Por plataforma' }).click()
  await expect(page.getByRole('heading', { name: 'Netflix' })).toBeVisible()
  await page.goto('/diario')
  await page.getByLabel('Ir a una fecha').fill('2025-01-10')
  await expect(page.locator('.log').first()).toContainText('T1 E3')
})
test('calendario y servidor desde Ajustes', async () => {
  await page.goto('/ajustes')
  await page.getByRole('button', { name: 'Conexiones' }).click()
  await page.getByRole('button', { name: 'Crear calendario' }).click()
  const url = (await page.locator('#estrenos .code').textContent())!
  expect((await page.request.get(url)).headers()['content-type']).toContain('text/calendar')
  await page.getByRole('button', { name: 'Cuenta y servidor' }).click()
  await page.getByLabel('Dirección del código fuente').fill('https://example.org/voyen')
  await page.getByRole('button', { name: 'Guardar servidor' }).click()
  await expect(page.getByText('Servidor guardado')).toBeVisible()
  await page.goto('/privacidad')
  await expect(page.getByRole('link', { name: 'Código fuente' })).toHaveAttribute('href', 'https://example.org/voyen')
})
test('asistente de IA: se conecta, registra y se puede deshacer', async ({ request }) => {
  await page.goto('/ajustes?ver=asistente')
  await page.getByLabel('Nombre', { exact: true }).fill('Claude')
  await page.getByLabel('Permiso').selectOption('ai-write')
  await page.getByRole('button', { name: 'Crear acceso' }).click()
  const cmd = (await page.locator('#asistente .code').first().textContent())!,
    [, url, key] = /voyen (\S+) --header "Authorization: Bearer (\S+)"/.exec(cmd)!
  await axe('asistente')
  const use = async (name: string, args: object) => {
    const r = await request.post(url, {
      headers: { authorization: `Bearer ${key}` },
      data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
    })
    return JSON.parse((await r.json()).result.content[0].text)
  }
  const { items } = await use('search_library', { query: 'witcher' })
  await use('update_work', { id: items[0].id, addTags: ['desde la IA'] })
  await page.reload()
  await expect(page.getByText('Lee y registra')).toBeVisible()
  await page.getByRole('button', { name: /^Deshacer: The Witcher/ }).click()
  await expect(page.getByRole('cell', { name: 'Deshecho' })).toBeVisible()
  expect((await use('get_work', { id: items[0].id })).tags ?? []).not.toContain('desde la IA')
})
test('importar Netflix, sin duplicar', async () => {
  const file = {
    name: 'n.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Title,Date\n"Dark: Season 1: Secrets","25/12/2024"\n"Coco","24/12/2024"\n'),
  }
  for (const again of [false, true]) {
    await page.goto('/ajustes?ver=datos')
    await page.getByLabel('Archivo', { exact: true }).setInputFiles(file)
    await expect(page.getByText('2 registros de 2 obras')).toBeVisible()
    if (again) {
      await expect(page.getByText('2 ya estaban')).toBeVisible()
      break
    }
    await page.getByRole('button', { name: 'Importar', exact: true }).click()
    await expect(page.getByText('Se importaron 2 registros')).toBeVisible()
  }
})
test('captura externa dudosa se confirma una vez y se aprende', async () => {
  await page.goto('/ajustes?ver=conexiones')
  await page.getByLabel('Nombre', { exact: true }).first().fill('Extensión')
  await page.getByRole('button', { name: 'Crear acceso' }).click()
  const token = (await page.locator('#conexiones .code').first().textContent())!,
    send = (number: number) =>
      page.request
        .post('/api/captures', {
          headers: { authorization: `Bearer ${token}` },
          data: { kind: 'manga', title: 'Vagabundo (Español)', number, source: 'extension' },
        })
        .then(r => r.json())
  expect((await send(11)).status).toBe('pending')
  await page.goto('/por-confirmar')
  await axe('por confirmar')
  await page.getByRole('button', { name: 'Buscar' }).click()
  await page.getByRole('dialog').getByLabel('Título').fill('Vagabond')
  await page.getByRole('dialog').getByRole('button', { name: 'Es esta' }).first().click()
  await expect(page.getByText('Nada por confirmar')).toBeVisible()
  expect((await send(12)).status).toBe('logged')
})
test('todas las páginas: accesibles, sin desbordes, en claro, oscuro y móvil', async ({ browser }) => {
  test.setTimeout(120_000)
  const storageState = await page.context().storageState()
  const check = async ([w, h, scheme]: readonly [number, number, 'light' | 'dark']) => {
    const context = await browser.newContext({
      storageState,
      viewport: { width: w, height: h },
      colorScheme: scheme,
      locale: 'es-MX',
      serviceWorkers: 'block',
    })
    const p = await context.newPage()
    for (const u of [
      '/',
      '/buscar',
      '/biblioteca',
      '/biblioteca?ver=platform',
      '/biblioteca?ver=saga',
      '/diario',
      '/numeros',
      '/por-confirmar',
      '/ajustes',
      '/ajustes?ver=conexiones',
      '/ajustes?ver=asistente',
      '/ajustes?ver=datos',
      '/ajustes?ver=cuenta',
      '/obra/1',
      '/privacidad',
      '/no-existe',
    ]) {
      await p.goto(u)
      await p.waitForLoadState('networkidle')
      expect
        .soft(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${u} ${w}`)
        .toBeLessThanOrEqual(0)
      await axe(`${u} ${w} ${scheme}`, p)
    }
    await context.close()
  }
  await Promise.all(
    (
      [
        [1440, 900, 'light'],
        [1440, 900, 'dark'],
        [375, 740, 'dark'],
        [768, 1000, 'light'],
        [2340, 1110, 'dark'],
      ] as const
    ).map(check),
  )
})
test('inglés, cerrar sesión, contraseña errónea y volver', async () => {
  await page.goto('/ajustes')
  await page.getByLabel('Idioma').selectOption('en')
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await page.locator('.whoami').click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0)
  await page.locator('.whoami').click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByRole('banner').getByRole('link', { name: 'Sign in' }).click()
  await page.getByLabel('Username').fill(USER)
  await page.getByLabel(/^Password/).fill('incorrecta-1')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.getByLabel(/^Password/).fill(PASS)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.locator('.lead')).toBeVisible()
})

test('sin conexión se puede consultar lo ya visto', async ({ browser }) => {
  const context = await browser.newContext({
    storageState: await page.context().storageState(),
    serviceWorkers: 'allow',
    locale: 'es-MX',
  })
  const p = await context.newPage()
  await p.goto('/')
  await p.evaluate(() => navigator.serviceWorker.ready)
  // La primera visita ocurre antes de que el servicio tome el control; la segunda ya queda guardada.
  await p.reload()
  await expect(p.locator('.lead')).toBeVisible()
  await p.waitForLoadState('networkidle')
  await context.setOffline(true)
  await p.reload()
  await expect(p.locator('.lead')).toBeVisible()
  // Al entrar otra persona no queda nada guardado de la anterior.
  await context.setOffline(false)
  await p.evaluate(async () => (await caches.open('voyen-data-1')).put('/api/home?de=antes', new Response('{}')))
  await context.clearCookies()
  await p.goto('/entrar')
  await p.locator('[name=username]').fill(USER)
  await p.locator('[name=password]').fill(PASS)
  await p.locator('button.main-action').click()
  await expect(p.locator('.lead')).toBeVisible()
  expect(await p.evaluate(async () => !!(await caches.match('/api/home?de=antes')))).toBe(false)
  await context.close()
})
