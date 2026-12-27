import { expect, test, type Page } from '@playwright/test'
import { PASS, check as checkPage, skipGuides, watcher } from './helpers.ts'

// Listas, enlaces públicos y lo que se recibe de otra persona.
test.describe.configure({ mode: 'serial' })
let page: Page
const errors: string[] = []
const watch = watcher(errors)
test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext({ serviceWorkers: 'block', locale: 'es-MX' })).newPage()
  await skipGuides(page)
  watch(page)
  await page.request.post('/api/setup', { data: { username: 'ana', password: PASS, tz: 'America/Mexico_City' } })
  await page.request.patch('/api/me/profile', { data: { name: 'Ana', pin: '2468' } })
  await page.request.post('/api/profiles', { data: { name: 'Luis', role: 'member' } })
  await page.request.post('/api/home-device', { data: { on: true } })
  const coco = await work('Coco', { runtime: 105 })
  await page.request.post(`/api/works/${coco}/events`, { data: { at: new Date().toISOString() } })
  await page.goto('/')
  await page.evaluate(() => (sessionStorage.picked = '1'))
})
test.afterAll(() => expect(errors).toEqual([]))
const check = (name: string, on = page) => checkPage(name, on)
const work = async (title: string, more: object = {}, status = 'planned') =>
  (
    await (
      await page.request.post('/api/works', { data: { status, manual: { kind: 'movie', title, ...more } } })
    ).json()
  ).id as number
const dialog = () => page.getByRole('dialog')
const option = async (name: string) => {
  await page.getByRole('button', { name: 'Más opciones' }).click()
  await page.getByRole('button', { name, exact: true }).click()
}

test('lista: crear desde la obra, ordenar con teclado y anotar', async () => {
  for (const [i, title] of ['Ran', 'Vivir', 'Sanjuro'].entries()) {
    const id = await work(title)
    await page.goto(`/obra/${id}`)
    await option('Agregar a una lista')
    if (i) await dialog().getByLabel('Kurosawa').check()
    else {
      await dialog().getByLabel('Lista nueva').fill('Kurosawa')
      await dialog().getByRole('button', { name: 'Crear y agregar' }).click()
    }
    await expect(dialog().getByLabel('Kurosawa')).toBeChecked()
    await dialog().getByRole('button', { name: 'Listo' }).click()
  }
  await page.getByRole('link', { name: 'Kurosawa' }).click()
  await page.getByRole('button', { name: 'Subir Sanjuro' }).focus()
  await page.keyboard.press('Enter')
  await page.getByLabel('Nota de Ran').fill('La última grande')
  await page.keyboard.press('Tab')
  await page.waitForLoadState('networkidle')
  await page.reload()
  await expect(page.locator('.ranked .clip[href]')).toHaveText(['Ran', 'Sanjuro', 'Vivir'])
  await expect(page.getByLabel('Nota de Ran')).toHaveValue('La última grande')
  await check('lista')
  await page.goto('/biblioteca?ver=listas')
  await expect(page.locator('.list-card')).toContainText('3 obras')
  await check('listas')
  await page.locator('.list-card').click()
})
let link = ''
test('compartir la lista: se ve sin cuenta, con vista previa y sin nada privado', async ({ browser, request }) => {
  await page.getByRole('button', { name: 'Compartir' }).click()
  await check('compartir')
  await dialog().getByLabel('Mensaje').fill('Empieza por Ran')
  await dialog().getByRole('button', { name: 'Crear enlace' }).click()
  link = (await dialog().locator('.code').textContent())!
  expect(link).toMatch(/\/c\/kurosawa-[a-f0-9]{24}$/)
  const html = await (await request.get(link)).text()
  expect(html).toContain('<title>Kurosawa · Voyen</title>')
  expect(html).toMatch(/og:image"\s+content="http[^"]+card\.jpg"/)
  const guest = await (await browser.newContext({ serviceWorkers: 'block', locale: 'es-MX' })).newPage()
  watch(guest)
  await guest.goto(link)
  await expect(guest.getByRole('heading', { level: 1 })).toHaveText('Kurosawa')
  await expect(guest.getByText('Una lista de Ana')).toBeVisible()
  await expect(guest.getByText('La última grande')).toBeVisible()
  await check('enlace público', guest)
  // Pregunta una vez dónde está su Voyen y lo lleva ahí con el enlace.
  await guest.getByRole('link', { name: 'Agregar a mi Voyen' }).click()
  await guest.getByRole('dialog').getByLabel('Dirección').fill(new URL(link).origin)
  await guest.getByRole('dialog').getByRole('button', { name: 'Continuar' }).click()
  await expect(guest).toHaveURL(/\/recibir\?de=/)
  await expect(guest.getByRole('button', { name: 'Entrar' })).toBeVisible()
  await guest.context().close()
})
test('recibir: revisar, quitar una y guardar como lista', async () => {
  const { id } = (await (await page.request.get('/api/profiles')).json()).find((p: any) => p.name === 'Luis')
  await page.request.post(`/api/profiles/${id}/enter`, { data: {} })
  // Pegar el enlace en el buscador también sirve.
  await page.goto('/buscar')
  await page.getByLabel('Título o enlace').fill(link)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kurosawa')
  await expect(page.getByRole('button', { name: 'Dejar pendientes (3)' })).toBeVisible()
  await check('recibir')
  await page.getByLabel('Incluir Vivir').uncheck()
  await page.getByRole('button', { name: 'Guardar como lista' }).click()
  await expect(page.locator('.ranked .clip[href]')).toHaveText(['Ran', 'Sanjuro'])
  await page.goto(`/recibir?de=${encodeURIComponent('https://example.com/nada')}`)
  await expect(page.getByRole('alert')).toHaveText('Ese enlace no es de Voyen')
})
test('dejar de compartir apaga el enlace; año y metas', async ({ request }) => {
  const ana = (await (await page.request.get('/api/profiles')).json())[0].id
  await page.request.post(`/api/profiles/${ana}/enter`, { data: { secret: '2468' } })
  await page.goto('/numeros')
  await page.getByRole('button', { name: 'Poner una meta' }).click()
  await dialog().getByLabel('Películas').fill('24')
  await dialog().getByRole('button', { name: 'Guardar' }).click()
  await expect(page.locator('.goals')).toContainText('1 de 24')
  await page.getByLabel('Periodo').selectOption(String(new Date().getFullYear()))
  await page.getByRole('button', { name: /^Compartir mi/ }).click()
  await dialog().getByRole('button', { name: 'Crear enlace' }).click()
  await page.goto((await dialog().locator('.code').textContent())!)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/de Ana$/)
  await check('año público')
  await page.goto('/ajustes?ver=datos')
  await expect(page.getByRole('heading', { name: 'Lo que compartes' })).toBeVisible()
  await page.getByRole('button', { name: 'Dejar de compartir' }).last().click()
  await expect(page.getByRole('button', { name: 'Dejar de compartir' })).toHaveCount(1)
  expect((await request.get(`/api/public/${link.split('-').at(-1)}`)).status()).toBe(404)
  await page.goto(link)
  await expect(page.getByRole('heading', { name: 'Este enlace ya no existe' })).toBeVisible()
})
