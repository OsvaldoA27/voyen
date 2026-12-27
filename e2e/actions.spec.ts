import { expect, test, type Page } from '@playwright/test'
import { skipGuides } from './helpers.ts'
import { readFileSync } from 'node:fs'

// Lo que se usa poco y duele si falla: editar, borrar, unir, respaldar, revocar y cambiar la contraseña.
test.describe.configure({ mode: 'serial' })
const USER = 'prueba',
  PASS = 'clave-larga-123',
  NEXT = 'otra-clave-larga-456'
let page: Page
const errors: string[] = []
test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext({ serviceWorkers: 'block', locale: 'es-MX' })).newPage()
  await skipGuides(page)
  page.on('pageerror', e => errors.push(String(e)))
  await page.request.post('/api/setup', { data: { username: USER, password: PASS, tz: 'America/Mexico_City' } })
})
test.afterAll(() => expect(errors).toEqual([]))
const add = async (title: string, kind: string) =>
  (
    await (
      await page.request.post('/api/works', { data: { status: 'active', manual: { kind, title, total: 10 } } })
    ).json()
  ).id as number
const option = async (name: string) => {
  await page.getByRole('button', { name: 'Más opciones' }).click()
  await page.getByRole('button', { name, exact: true }).click()
}
const dialog = () => page.getByRole('dialog')

test('editar y borrar un registro del historial', async () => {
  const id = await add('Monster', 'manga')
  await page.request.post(`/api/works/${id}/events`, { data: { number: 3 } })
  await page.goto(`/obra/${id}`)
  await page.getByRole('button', { name: /^Editar Monster/ }).click()
  await dialog().getByLabel('Capítulo').fill('5')
  await dialog().getByRole('button', { name: 'Guardar' }).click()
  await expect(page.locator('.where')).toHaveText('Voy en el capítulo 5')
  await page.getByRole('button', { name: /^Borrar Monster/ }).click()
  await dialog().getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.locator('.log')).toHaveCount(1)
  await page.getByRole('button', { name: /^Borrar Monster/ }).click()
  await dialog().getByRole('button', { name: 'Borrar' }).click()
  await expect(page.locator('.log')).toHaveCount(0)
})
test('volver a empezar guarda la vuelta anterior; favorito y quitar', async () => {
  const id = await add('Pluto', 'manga')
  await page.request.post(`/api/works/${id}/events`, { data: { number: 10, numberFrom: 1 } })
  await page.goto(`/obra/${id}`)
  await option('Volver a empezar')
  await dialog().getByRole('button', { name: 'Volver a empezar' }).click()
  await expect(page.getByText('vuelta 2')).toBeVisible()
  await expect(page.locator('.log')).toHaveCount(1)
  const fav = page.getByRole('button', { name: 'Favorito' })
  await fav.click()
  await expect(fav).toHaveAttribute('aria-pressed', 'true')
  await option('Quitar de la biblioteca')
  await dialog().getByRole('button', { name: 'Quitar' }).click()
  await expect(page).toHaveURL(/\/biblioteca/)
  expect((await page.request.get(`/api/works/${id}`)).status()).toBe(404)
})
test('buscar y agregar desde una fuente; aviso si una no responde', async () => {
  const id = await add('Dark', 'tv')
  await page.route('**/api/search?*', r =>
    r.fulfill({
      json: {
        library: [],
        items: [{ provider: 'tvmaze', externalId: '1', kind: 'tv', title: 'Dark', year: 2017, workId: null }],
        failed: ['Kitsu'],
      },
    }),
  )
  let sent: any
  await page.route('**/api/works', r => {
    sent = r.request().postDataJSON()
    return r.fulfill({ status: 201, json: { id } })
  })
  await page.goto('/buscar?q=dark')
  await expect(page.getByText('No respondió: Kitsu. Faltan resultados.')).toBeVisible()
  await page.getByRole('button', { name: 'Empezar Dark' }).click()
  await expect(page).toHaveURL(`/obra/${id}`)
  expect(sent).toMatchObject({ provider: 'tvmaze', externalId: '1', status: 'active' })
  await page.unroute('**/api/works')
  await page.route('**/api/works/*/link', r => {
    sent = r.request().postDataJSON()
    return r.fulfill({ json: { id } })
  })
  await option('Enlazar con una fuente')
  await dialog()
    .getByRole('button', { name: /^Usar Dark/ })
    .click()
  await expect(dialog()).toHaveCount(0)
  expect(sent).toMatchObject({ provider: 'tvmaze', externalId: '1' })
  await page.unrouteAll()
})
test('por confirmar: sugerencia, crear, descartar e ignorar', async () => {
  const send = (title: string) =>
    page.request.post('/api/captures', { data: { kind: 'manga', title, number: 1, source: 'extension' } })
  await send('Historia nueva')
  await page.goto('/por-confirmar')
  await page.getByRole('button', { name: 'Crear con este nombre' }).click()
  await expect(page.getByText('Se anotó 1 registro')).toBeVisible()
  await expect(page.getByText('Nada por confirmar')).toBeVisible()
  for (const [name, back] of [
    ['Descartar', true],
    ['Ignorar siempre', false],
  ] as const) {
    await send('Publicidad')
    await page.reload()
    await page.getByRole('button', { name }).click()
    await expect(page.getByText('Nada por confirmar')).toBeVisible()
    await send('Publicidad')
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Publicidad' })).toHaveCount(back ? 1 : 0)
    if (!back) await expect(page.getByText('Nada por confirmar')).toBeVisible()
    else await page.request.delete(`/api/captures/${(await (await page.request.get('/api/captures')).json())[0].id}`)
  }
})
test('dejar de ignorar', async () => {
  await page.getByRole('button', { name: 'Dejar de ignorar publicidad' }).click()
  await expect(page.getByRole('heading', { name: 'Ignorados' })).toHaveCount(0)
  await page.request.post('/api/captures', { data: { kind: 'manga', title: 'Publicidad', number: 1 } })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Publicidad' })).toBeVisible()
})
test('suscripción y tipo propio desde Ajustes', async () => {
  await page.goto('/ajustes')
  await page.getByText('Agregar suscripción').click()
  await page.getByLabel('Plataforma').fill('Mubi')
  await page.getByLabel('Precio al mes').fill('149')
  await page.getByRole('button', { name: 'Agregar', exact: true }).click()
  await expect(page.getByRole('cell', { name: 'Mubi', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Quitar Mubi' }).click()
  await expect(page.getByRole('cell', { name: 'Mubi', exact: true })).toHaveCount(0)
  await page.getByText('Crear un tipo').click()
  await page.getByLabel('Nombre', { exact: true }).fill('Concierto')
  await page.getByLabel('En plural').fill('Conciertos')
  await page.getByRole('button', { name: 'Crear', exact: true }).click()
  await expect(page.getByRole('cell', { name: 'Conciertos', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Quitar Conciertos' }).click()
  await expect(page.getByRole('cell', { name: 'Conciertos', exact: true })).toHaveCount(0)
})
test('descargar todo, perder una obra y recuperarla', async () => {
  const id = await add('No me pierdas', 'book')
  await page.goto('/ajustes?ver=datos')
  const [d] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Descargar todo' }).click(),
  ])
  const file = readFileSync(await d.path())
  await page.request.delete(`/api/works/${id}`)
  const input = page.getByLabel('Restaurar desde un archivo de Voyen')
  await input.setInputFiles({ name: 'mal.json', mimeType: 'application/json', buffer: Buffer.from('{mal') })
  await expect(page.getByText('El archivo no es válido')).toBeVisible()
  await input.setInputFiles({ name: 'voyen.json', mimeType: 'application/json', buffer: file })
  await dialog().getByRole('button', { name: 'Reemplazar' }).click()
  await expect(page.getByText(/^Restauradas \d+ obras/)).toBeVisible()
  await page.goto('/biblioteca?q=pierdas')
  await expect(page.locator('.tile', { hasText: 'No me pierdas' })).toBeVisible()
})
test('revocar un acceso lo corta; cambiar contraseña cierra lo demás', async ({ request }) => {
  await page.goto('/ajustes?ver=conexiones')
  await page.getByLabel('Nombre', { exact: true }).fill('Vieja')
  await page.getByRole('button', { name: 'Crear acceso' }).click()
  const token = (await page.locator('#conexiones .code').first().textContent())!,
    ask = async () => (await request.get('/api/home', { headers: { authorization: `Bearer ${token}` } })).status()
  expect(await ask()).toBe(200)
  await page.getByRole('button', { name: 'Revocar Vieja' }).click()
  await dialog().getByRole('button', { name: 'Revocar' }).click()
  await expect(page.getByRole('button', { name: 'Revocar Vieja' })).toHaveCount(0)
  expect(await ask()).toBe(401)
  await request.post('/api/login', { data: { username: USER, password: PASS } })
  expect((await request.get('/api/home')).status()).toBe(200)
  await page.goto('/ajustes?ver=cuenta')
  await page.getByLabel('Contraseña actual').fill(PASS)
  await page.getByLabel(/^Nueva, 10/).fill(NEXT)
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click()
  await expect(page.getByText(/^Contraseña cambiada/)).toBeVisible()
  expect((await request.get('/api/home')).status()).toBe(401)
  await page.reload()
  await expect(page.getByLabel('Contraseña actual')).toBeVisible()
})
