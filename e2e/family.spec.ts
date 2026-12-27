import { expect, test, type Page } from '@playwright/test'
import { PASS, check as checkPage, skipGuides, watcher } from './helpers.ts'

// Varias personas en una instalación.
test.describe.configure({ mode: 'serial' })
let page: Page
const errors: string[] = []
const watch = watcher(errors)
test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext({ serviceWorkers: 'block', locale: 'es-MX' })).newPage()
  await skipGuides(page)
  watch(page)
  await page.request.post('/api/setup', { data: { username: 'ana', password: PASS, tz: 'America/Mexico_City' } })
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

const leave = async (name: string) => {
  await page.getByRole('button', { name: `Cuenta de ${name}` }).click()
  await page.getByRole('button', { name: 'Cambiar de perfil' }).click()
}
const enter = async (name: string, pin?: string) => {
  await page
    .getByRole('button', { name, exact: true })
    .or(page.getByRole('button', { name: `con PIN ${name}` }))
    .click()
  if (pin) {
    await dialog().getByLabel('PIN').fill(pin)
    await page.keyboard.press('Enter')
  }
  await expect(page.locator('.side .whoami')).toContainText(name)
}

test('con una sola persona no aparece nada de perfiles', async () => {
  await work('Coco', { year: 2017, runtime: 105 })
  await page.goto('/')
  await expect(page.locator('.lead')).toBeVisible()
  await page.locator('.whoami').click()
  await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cambiar de perfil' })).toHaveCount(0)
  await page.goto('/hoy')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('¿Qué veo hoy?')
  await expect(page.getByText('¿Con quién?')).toHaveCount(0)
})
test('crear perfiles y ponerse color y PIN', async () => {
  await page.goto('/ajustes?ver=perfil')
  await page.getByLabel('Nombre').fill('Ana')
  await page.getByRole('radio', { name: 'Morado' }).check()
  await page.getByLabel(/^PIN/).fill('2468')
  await page.getByRole('button', { name: 'Guardar perfil' }).click()
  await expect(page.getByText('Perfil guardado')).toBeVisible()
  for (const [name, role] of [
    ['Luis', 'member'],
    ['Mía', 'child'],
  ]) {
    await page.getByRole('button', { name: 'Agregar persona' }).click()
    await dialog().getByLabel('Nombre').fill(name)
    await dialog().getByLabel('Tipo de perfil').selectOption(role)
    if (name === 'Luis') await check('alta de perfil')
    await dialog().getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  }
  await expect(page.locator('.whoami')).toHaveText('AAna')
  await check('perfil')
})
test('equipo de la casa: elegir, PIN equivocado, cambiar y no mezclar', async () => {
  await page.getByLabel('Este es un equipo de la casa').check()
  await expect(page.getByText('Aquí se preguntará quién eres al abrir')).toBeVisible()
  await leave('Ana')
  await expect(page.getByRole('heading', { name: '¿Quién eres?' })).toBeVisible()
  await check('quién eres')
  await page.getByRole('button', { name: 'Ana' }).click()
  await dialog().getByLabel('PIN').fill('1111')
  await dialog().getByRole('button', { name: 'Entrar' }).click()
  await expect(dialog().getByRole('alert')).toHaveText('PIN incorrecto')
  await dialog().getByRole('button', { name: 'Cancelar' }).click()
  await page.getByRole('button', { name: 'Luis' }).click()
  await expect(page.getByRole('heading', { name: '¿En qué vas?' })).toBeVisible()
  await page.goto('/biblioteca')
  await expect(page.getByText('Tu biblioteca está vacía')).toBeVisible()
  // Luis abre su lista a los demás y deja un pendiente.
  await page.goto('/ajustes?ver=perfil')
  await page.getByLabel(/Usar mis pendientes/).check()
  await expect(page.getByLabel(/Usar mis pendientes/)).toBeChecked()
  await expect(page.getByText('Perfiles de la casa')).toHaveCount(0)
  await work('Coco', { year: 2017, runtime: 105 })
})
test('perfil infantil: solo ve lo que puede usar', async () => {
  await page.goto('/')
  await leave('Luis')
  await enter('Mía')
  await page.goto('/ajustes')
  await expect(page.getByRole('group', { name: 'Apartado' }).getByRole('button')).toHaveText(['General', 'Perfil'])
  await expect(page.getByRole('heading', { name: 'Suscripciones' })).toHaveCount(0)
  await leave('Mía')
  await enter('Ana', '2468')
  await expect(page.locator('.lead')).toBeVisible()
})
test('abrir de nuevo pregunta; una segunda pestaña no saca a nadie', async () => {
  const tab = await page.context().newPage()
  watch(tab)
  await tab.goto('/diario')
  await expect(tab.getByRole('heading', { level: 1 })).toHaveText('Diario')
  await tab.close()
  // Sin otra pestaña abierta y sin memoria de sesión, es como encender el equipo.
  await page.evaluate(() => sessionStorage.clear())
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '¿Quién eres?' })).toBeVisible()
  await enter('Ana', '2468')
  await expect(page.locator('.lead')).toBeVisible()
})
test('una pestaña que se quedó con otro perfil se recarga sin anotar', async () => {
  const tab = await page.context().newPage()
  watch(tab)
  await tab.goto('/')
  await expect(tab.locator('.lead')).toBeVisible()
  const { id } = (await (await page.request.get('/api/profiles')).json()).find((p: any) => p.name === 'Luis')
  await page.request.post(`/api/profiles/${id}/enter`, { data: {} })
  await tab.getByRole('button', { name: 'Ya la vi' }).first().click()
  await expect(tab.locator('.whoami')).toHaveText('LLuis')
  expect((await (await page.request.get('/api/history')).json()).items).toEqual([])
  await tab.close()
  const ana = (await (await page.request.get('/api/profiles')).json())[0].id
  await page.request.post(`/api/profiles/${ana}/enter`, { data: { secret: '2468' } })
})
test('qué vemos hoy: lo que quieren los dos, y verlo juntos', async () => {
  await work('Roma', { year: 2018, runtime: 135 })
  await page.goto('/hoy')
  await page.getByRole('button', { name: 'Luis' }).click()
  await expect(page.locator('.tile').first()).toContainText('Ana, Luis')
  await page.getByLabel('Tiempo disponible').selectOption('130')
  await expect(page.locator('.tile')).toHaveCount(1)
  await page.getByRole('button', { name: 'Elegir por mí' }).click()
  await expect(page.locator('.pick')).toContainText('Coco')
  await check('qué vemos hoy')
  await page.getByRole('link', { name: 'Ver esta' }).click()
  await page.getByRole('button', { name: 'Con detalles' }).click()
  await dialog().getByRole('button', { name: 'Luis' }).click()
  await dialog().getByRole('button', { name: 'Guardar' }).click()
  await expect(page.locator('.log')).toContainText('Luis')
  await page.goto('/hoy')
  await page.getByRole('button', { name: 'Luis' }).click()
  await expect(page.locator('.tile')).toHaveCount(1)
  await expect(page.locator('.tile')).toContainText('Roma')
})
test('recomendar en casa y responder', async () => {
  await page.locator('.tile').click()
  await option('Recomendar en casa')
  await dialog().getByRole('button', { name: 'Luis' }).click()
  await dialog().getByLabel('Mensaje, opcional').fill('Para el domingo')
  await dialog().getByRole('button', { name: 'Recomendar' }).click()
  await expect(page.getByText('Recomendación enviada')).toBeVisible()
  await leave('Ana')
  await enter('Luis')
  await page.getByRole('link', { name: 'Te recomendaron algo' }).click()
  await expect(page.locator('.suggestion')).toContainText('Para el domingo')
  await check('recomendación')
  await page.locator('.suggestion').getByRole('button', { name: 'Pendiente' }).click()
  await expect(page.locator('.suggestion')).toHaveCount(0)
  await page.goto('/biblioteca?q=Roma')
  await page.locator('.tile').click()
  await expect(page.getByText('Recomendación de Ana')).toBeVisible()
  await leave('Luis')
  await enter('Ana', '2468')
  await expect(page.locator('.whoami')).toBeVisible()
})
