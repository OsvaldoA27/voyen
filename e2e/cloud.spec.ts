import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { PASS, check, skipGuides, watcher } from './helpers.ts'

// Modo nube: una entrada común y cada cuenta en su subdominio.
test.describe.configure({ mode: 'serial' })
const FRONT = 'http://localhost:4796',
  ANA = 'http://ana.localhost:4796',
  errors: string[] = [],
  watch = watcher(errors),
  cli = (...a: string[]) =>
    execFileSync('node', ['--disable-warning=ExperimentalWarning', 'server/cloud/cli.ts', ...a], {
      env: { ...process.env, DATA_DIR: join(process.env.E2E_DIR!, 'cloud') },
      encoding: 'utf8',
    }).trim()
let ana: Page, visit: Page
const signIn = async (p: Page, password: string) => {
  await p.getByLabel('Usuario').fill('ana')
  await p.getByLabel('Contraseña', { exact: true }).fill(password)
  await p.getByRole('button', { name: 'Entrar' }).click()
  await expect(p.getByRole('link', { name: 'Ajustes' }).first()).toBeVisible()
}
test.beforeAll(async ({ browser }) => {
  const open = async () => {
    const p = await (await browser.newContext({ serviceWorkers: 'block', locale: 'es-MX' })).newPage()
    await skipGuides(p)
    watch(p)
    return p
  }
  ;[ana, visit] = [await open(), await open()]
})
test.afterAll(() => expect(errors).toEqual([]))

test('crear una cuenta con invitación y entrar a su dirección', async () => {
  await ana.goto(FRONT)
  await ana.getByRole('link', { name: 'Crear cuenta' }).first().click()
  await check('crear cuenta', ana)
  await ana.getByLabel('Nombre', { exact: true }).fill('Ana')
  await ana.getByLabel(/^Contraseña, 10/).fill(PASS)
  await ana.getByLabel('Invitación').fill('no-existe')
  await ana.getByRole('button', { name: 'Crear cuenta' }).click()
  await expect(ana.getByRole('alert')).toContainText('invitación')
  await ana.getByLabel('Invitación').fill(cli('invitar'))
  await ana.getByRole('button', { name: 'Crear cuenta' }).click()
  await expect(ana.getByRole('heading', { name: 'Tu Voyen está listo' })).toBeVisible()
  await check('cuenta lista', ana)
  await ana.getByRole('link', { name: 'Entrar' }).click()
  await expect(ana).toHaveURL(`${ANA}/entrar`)
  await signIn(ana, PASS)
  expect(cli('cuentas')).toMatch(/^ana\t/)
})
test('desde la entrada se llega a la cuenta por su nombre', async () => {
  await visit.goto(`${FRONT}/entrar`)
  await check('entrada', visit)
  await visit.getByLabel('Nombre', { exact: true }).fill('ana')
  await visit.getByRole('button', { name: 'Continuar' }).click()
  await expect(visit).toHaveURL(`${ANA}/entrar`)
  await visit.goto(`${ANA}/`)
  await expect(visit.getByLabel('Usuario')).toBeVisible()
  await visit.goto(`${FRONT}/privacidad`)
  await expect(visit.getByText('quien opera el servidor puede abrirlo')).toBeVisible()
})
test('los ajustes no ofrecen lo que la nube no alcanza', async () => {
  await ana.goto(`${ANA}/ajustes?ver=conexiones`)
  await expect(ana.getByRole('heading', { name: 'Juegos, películas y series' })).toBeVisible()
  await expect(ana.getByRole('heading', { name: 'Tus servidores' })).toHaveCount(0)
  await ana.goto(`${ANA}/ajustes?ver=cuenta`)
  await expect(ana.getByRole('heading', { name: 'Cerrar la cuenta' })).toBeVisible()
  await expect(ana.getByRole('heading', { name: 'Servidor' })).toHaveCount(0)
  await check('cuenta en la nube', ana)
})
test('su dirección es su página pública para quien llega de fuera', async () => {
  await ana.goto(`${ANA}/ajustes?ver=perfil#pagina`)
  await ana.getByLabel('Encender mi página').check()
  await ana.getByRole('button', { name: 'Guardar página' }).click()
  await expect(ana.locator('#pagina').getByText(ANA, { exact: true })).toBeVisible()
  await visit.goto(ANA)
  await expect(visit.getByRole('heading', { level: 1 })).toHaveText('ana')
  await expect(visit.getByRole('link', { name: 'Entrar' })).toBeVisible()
  await check('página en la nube', visit)
})
test('quien opera restablece una contraseña, y la dueña cierra su cuenta', async () => {
  const next = cli('clave', 'ana')
  await ana.goto(`${ANA}/entrar`)
  await signIn(ana, next)
  await ana.goto(`${ANA}/ajustes?ver=cuenta`)
  await ana.getByRole('button', { name: 'Cerrar la cuenta' }).click()
  await ana.getByRole('dialog').getByLabel('Confirma con tu contraseña').fill(next)
  await check('cerrar cuenta', ana)
  await ana.getByRole('dialog').getByRole('button', { name: 'Borrar todo' }).click()
  await expect(ana).toHaveURL(`${FRONT}/`)
  expect((await visit.goto(`${ANA}/`))!.status()).toBe(404)
  expect(cli('cuentas')).toBe('')
})
