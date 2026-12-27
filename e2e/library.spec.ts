import { expect, test, type Page } from '@playwright/test'
import { PASS, check, skipGuides, watcher } from './helpers.ts'

test.describe.configure({ mode: 'serial' })
let page: Page
const errors: string[] = []
test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext({ serviceWorkers: 'block', locale: 'es-MX' })).newPage()
  await skipGuides(page)
  watcher(errors)(page)
  await page.request.post('/api/setup', { data: { username: 'ana', password: PASS, tz: 'America/Mexico_City' } })
})
test.afterAll(() => expect(errors).toEqual([]))
const tiles = () => page.locator('.grid .tile')
const bar = () => page.getByRole('region', { name: 'Obras seleccionadas' })

test('hoja propia: reconoce columnas, se corrige una y se importa', async () => {
  await page.goto('/ajustes?ver=datos')
  await page.getByRole('button', { name: 'Otra hoja (CSV)' }).click()
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'mis-lecturas.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'Título;Tipo;Terminado el;Puntos\nVagabond;Manga;;9\nMonster;Manga;;10\nPluto;Manga;;8\nCoco;Película;12/11/2023;7\n',
      ),
    })
  await expect(page.getByText('4 registros de 4 obras')).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Título' })).toHaveValue('Título')
  await page.getByRole('combobox', { name: 'Calificación' }).selectOption('Puntos')
  await page.getByRole('combobox', { name: 'Fecha' }).selectOption('Terminado el')
  await expect(page.getByRole('row', { name: /Coco/ })).toContainText('12 nov 2023')
  await check('importar hoja', page)
  await page.getByRole('button', { name: 'Importar', exact: true }).click()
  await expect(page.getByText('Se importaron 1 registros')).toBeVisible()
})
test('cambiar varias obras a la vez y deshacer', async () => {
  await page.goto('/biblioteca?kind=manga')
  await expect(tiles()).toHaveCount(3)
  await page.getByRole('button', { name: 'Seleccionar', exact: true }).click()
  await tiles().filter({ hasText: 'Monster' }).click()
  await page.getByRole('checkbox', { name: /Pluto/ }).press('Space')
  await expect(bar().getByRole('status')).toHaveText('2 obras')
  await check('seleccionar', page)
  await bar().getByRole('button', { name: 'Elegir las 3' }).click()
  await expect(bar().getByRole('status')).toHaveText('3 obras')
  await bar().getByRole('button', { name: 'Cambiar' }).click()
  const d = page.getByRole('dialog')
  await d.getByLabel('Estado').selectOption('paused')
  await d.getByLabel('Agregar etiqueta').fill('Seinen')
  await check('cambiar varias', page)
  await d.getByRole('button', { name: 'Aplicar' }).click()
  await expect(page.getByText('Listo: 3 obras')).toBeVisible()
  await page.goto('/biblioteca?tag=Seinen&status=paused')
  await expect(tiles()).toHaveCount(3)
  await page.getByRole('button', { name: 'Seleccionar', exact: true }).click()
  await tiles().first().click()
  await bar().getByRole('button', { name: 'Cambiar' }).click()
  await d.getByLabel('Estado').selectOption('active')
  await d.getByRole('button', { name: 'Aplicar' }).click()
  await expect(tiles()).toHaveCount(2)
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(tiles()).toHaveCount(3)
})
test('guardar una vista, volver a ella y borrarla', async () => {
  await page.goto('/biblioteca?kind=manga&status=paused')
  await page.getByRole('button', { name: 'Guardar vista' }).click()
  await page.getByRole('dialog').getByLabel('Nombre').fill('Manga en pausa')
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
  await page.goto('/biblioteca')
  await expect(tiles()).toHaveCount(4)
  const view = page.getByRole('button', { name: 'Manga en pausa' })
  await view.click()
  await expect(tiles()).toHaveCount(3)
  await expect(view).toHaveAttribute('aria-pressed', 'true')
  await check('vistas', page)
  await page.getByRole('button', { name: 'Borrar vista' }).click()
  await expect(view).toHaveCount(0)
})
test('quitar varias pide confirmar', async () => {
  await page.goto('/biblioteca?kind=manga')
  await page.getByRole('button', { name: 'Seleccionar', exact: true }).click()
  await tiles().filter({ hasText: 'Pluto' }).click()
  await bar().getByRole('button', { name: 'Quitar' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Quitar' }).click()
  await expect(tiles()).toHaveCount(2)
  await expect(bar()).toHaveCount(0)
})
test('un día como hoy y la comparación con el año anterior', async () => {
  // La fecha local de la cuenta, no la del equipo que corre la prueba.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date()),
    year = +today.slice(0, 4)
  test.skip(today.endsWith('02-29'), 'el 29 de febrero no existe el año anterior')
  const { id } = await (
    await page.request.post('/api/works', {
      data: { status: 'done', manual: { kind: 'movie', title: 'Perfect Blue' } },
    })
  ).json()
  for (const [y, minutes] of [
    [year - 1, 100],
    [year, 150],
  ])
    await page.request.post(`/api/works/${id}/events`, { data: { at: `${y}${today.slice(4)}`, minutes } })
  await page.goto('/')
  const shelf = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Un día como hoy' }) })
  await expect(shelf).toContainText('Perfect Blue')
  await expect(shelf).toContainText('Hace 1 año')
  await check('un día como hoy', page)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/dia.png`, fullPage: true })
  await page.goto('/numeros')
  await page.getByLabel('Periodo').selectOption(String(year))
  await expect(page.getByText('50% más que antes')).toBeVisible()
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/anual.png` })
})
test('episodios: abren en el servicio elegido, y el enlace exacto si ya se conoce', async () => {
  const { id } = await (
    await page.request.post('/api/works', { data: { manual: { kind: 'tv', title: 'Los faros del norte' } } })
  ).json()
  await page.request.post(`/api/works/${id}/events`, {
    data: { season: 1, number: 1, platform: 'Netflix', url: 'https://www.netflix.com/watch/11' },
  })
  // Sin internet no hay fuente que traiga los episodios: se ponen con un respaldo.
  const copy = await (await page.request.get('/api/export.json')).json(),
    work = copy.works.find((w: { title: string }) => w.title === 'Los faros del norte')
  work.watch = JSON.stringify([{ name: 'Prime Video' }, { name: 'Netflix', url: 'https://www.netflix.com/title/1' }])
  copy.units = [1, 2, 3].map(number => ({
    work_id: work.id,
    season: 1,
    number,
    title: 'Un título de episodio bastante largo para que no quepa en un teléfono',
    runtime: 40,
    air_date: '2024-01-01',
  }))
  expect((await page.request.post('/api/restore', { data: copy })).status()).toBe(200)
  await page.goto('/biblioteca?q=faros')
  await tiles().first().click()
  const go = (name: string) => page.getByRole('link', { name })
  await expect(go('Abrir el episodio 1 en Netflix')).toHaveAttribute('href', 'https://www.netflix.com/watch/11')
  await expect(go('Ir a Netflix para ver el episodio 2')).toHaveAttribute('href', 'https://www.netflix.com/title/1')
  await check('episodios', page)
  await page.getByRole('group', { name: 'Abrir los episodios en' }).getByRole('button', { name: 'Prime Video' }).click()
  await expect(go('Buscar en Prime Video para ver el episodio 1')).toHaveAttribute('href', /primevideo\.com\/search/)
})
