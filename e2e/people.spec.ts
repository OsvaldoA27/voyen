import { expect, test, type Page } from '@playwright/test'
import { PASS, check, skipGuides, watcher } from './helpers.ts'

// Página pública, reseñas, seguir a alguien y el puerto que solo enseña lo compartido.
test.describe.configure({ mode: 'serial' })
let ana: Page, luis: Page, visit: Page
const errors: string[] = [],
  watch = watcher(errors),
  ids: Record<string, number> = {}
const works = async (p: Page, l: [string, number, string][]) => {
  for (const [title, rating, status] of l) {
    const r = await p.request.post('/api/works', { data: { status, manual: { kind: 'movie', title, year: 2000 } } })
    ids[title] = (await r.json()).id
    if (rating) await p.request.patch(`/api/works/${ids[title]}`, { data: { rating } })
  }
}
test.beforeAll(async ({ browser }) => {
  const open = async () => {
    const p = await (await browser.newContext({ serviceWorkers: 'block', locale: 'es-MX' })).newPage()
    await skipGuides(p)
    watch(p)
    return p
  }
  ;[ana, luis, visit] = [await open(), await open(), await open()]
  await ana.request.post('/api/setup', { data: { username: 'ana', password: PASS, tz: 'America/Mexico_City' } })
  await ana.request.patch('/api/me/profile', { data: { name: 'Ana' } })
  await ana.request.post('/api/profiles', { data: { name: 'Luis', role: 'member', username: 'luis', password: PASS } })
  await luis.request.post('/api/login', { data: { username: 'luis', password: PASS } })
  await works(luis, [
    ['Ran', 5, 'done'],
    ['Mala', 1, 'done'],
    ['Juntos', 0, 'planned'],
  ])
  await works(ana, [
    ['Ran', 5, 'done'],
    ['Mala', 4.5, 'done'],
    ['Joya', 5, 'done'],
    ['Secreta', 5, 'done'],
    ['Juntos', 0, 'planned'],
  ])
})
test.afterAll(() => expect(errors).toEqual([]))

test('escribir una reseña con spoilers y ocultar una obra', async () => {
  await ana.goto(`/obra/${ids.Joya}`)
  await ana.getByLabel('Qué le dirías a alguien más').fill('El mayordomo lo sabía.')
  await ana.getByRole('button', { name: 'Guardar reseña' }).click()
  await expect(ana.getByText('Reseña guardada')).toBeVisible()
  await ana.getByLabel('Tiene spoilers').check()
  await ana.getByRole('button', { name: 'Favorito' }).click()
  await check('obra con reseña', ana)
  await ana.goto(`/obra/${ids.Secreta}`)
  await ana.getByRole('button', { name: 'Más opciones' }).click()
  await ana.getByRole('button', { name: 'Ocultar de mi página' }).click()
  await expect(ana.getByText('Esta obra está oculta')).toBeVisible()
})
test('encender la página: dirección, enlaces y apartados', async () => {
  await ana.goto('/ajustes?ver=perfil#pagina')
  const s = ana.locator('#pagina')
  await s.getByLabel('Encender mi página').check()
  await s.getByRole('textbox', { name: 'Dirección', exact: true }).fill('anita')
  await s.getByLabel('Sobre ti, opcional').fill('Cine viejo')
  for (const name of [/^Calificaciones/, /^Lo que quieres ver/]) await s.getByRole('checkbox', { name }).check()
  await s.getByRole('button', { name: 'Agregar enlace' }).click()
  await s.getByLabel('Nombre del enlace 1').fill('Blog')
  await s.getByLabel('Dirección del enlace 1').fill('https://ejemplo.org/')
  await s.getByRole('button', { name: 'Guardar página' }).click()
  await expect(s.getByRole('link', { name: 'Ver mi página' })).toHaveAttribute('href', '/u/anita')
  await check('ajustes de la página', ana)
})
test('cualquiera la abre sin cuenta, también por el puerto público', async () => {
  for (const base of ['', 'http://127.0.0.1:4788']) {
    await visit.goto(`${base}/u/anita`)
    await expect(visit.getByRole('heading', { level: 1 })).toHaveText('Ana')
    await expect(visit.getByRole('link', { name: 'Blog' })).toHaveAttribute('href', 'https://ejemplo.org/')
    await expect(visit.getByText('Secreta')).toHaveCount(0)
    await expect(visit.getByText('El mayordomo')).toHaveCount(0)
    await visit.getByRole('button', { name: 'Leer de todos modos Joya' }).click()
    await expect(visit.getByText('El mayordomo lo sabía.')).toBeVisible()
  }
  await check('página pública', visit)
  for (const path of ['/', '/entrar', '/ajustes']) {
    await visit.goto(`http://127.0.0.1:4788${path}`)
    await expect(visit.getByRole('heading', { name: 'Aquí no hay una página' })).toBeVisible()
  }
  await visit.goto('/u/nadie')
  await expect(visit.getByRole('heading', { name: 'Aquí no hay una página' })).toBeVisible()
  await check('sin página', visit)
})
test('seguir a Ana, comparar gustos y dejar pendiente lo que recomienda', async () => {
  await luis.goto('/gente')
  await expect(luis.getByRole('heading', { name: 'Sigue a alguien que use Voyen' })).toBeVisible()
  await check('gente vacía', luis)
  await luis.goto('/u/anita')
  await luis.getByRole('link', { name: 'Seguir en mi Voyen' }).click()
  await luis.getByRole('dialog').getByRole('button', { name: 'Seguir', exact: true }).click()
  await expect(luis.getByText('Coinciden en 1 de las 2 obras')).toBeVisible()
  await expect(luis.getByRole('heading', { name: 'Los dos la tienen pendiente' })).toBeVisible()
  await check('comparar', luis)
  await luis.getByRole('button', { name: 'Pendiente Joya' }).first().click()
  await expect(luis.getByRole('link', { name: 'Ya la tienes Joya' }).first()).toBeVisible()
  await luis.getByRole('link', { name: 'Gente' }).first().click()
  await expect(luis.getByText('Reseña de Ana')).toBeVisible()
  await check('gente', luis)
})
test('apagar la página la quita de todos lados', async () => {
  await ana.goto('/ajustes?ver=perfil#pagina')
  await ana.locator('#pagina').getByLabel('Encender mi página').uncheck()
  await ana.getByRole('button', { name: 'Guardar página' }).click()
  await expect(ana.getByText('Guardada, sigue apagada')).toBeVisible()
  await visit.goto('/u/anita')
  await expect(visit.getByRole('heading', { name: 'Aquí no hay una página' })).toBeVisible()
  await luis.goto('/gente')
  await luis.getByRole('link', { name: /Ana/ }).click()
  await luis.getByRole('button', { name: 'Dejar de seguir' }).click()
  await luis.getByRole('dialog').getByRole('button', { name: 'Dejar de seguir' }).click()
  await expect(luis.getByRole('heading', { name: 'Sigue a alguien que use Voyen' })).toBeVisible()
})

test('si algo de una pantalla no se puede dibujar, el menú sigue ahí', async () => {
  // Página aparte: aquí el error de consola es lo que se busca.
  const p = await ana.context().newPage()
  await skipGuides(p)
  await p.route('**/api/follows', r => r.fulfill({ json: [{ id: 1, name: 'Vera', color: 1, bio: '', error: null }] }))
  await p.route('**/api/follows/news', r => r.fulfill({ json: [{ who: null, day: null, work: null }] }))
  await p.goto('/gente')
  await expect(p.getByRole('heading', { name: 'No se pudo cargar' })).toBeVisible()
  await p.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Diario' }).click()
  await expect(p.getByRole('heading', { name: 'Diario', level: 1 })).toBeVisible()
  await p.close()
})
