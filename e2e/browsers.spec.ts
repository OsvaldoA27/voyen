import { expect, test } from '@playwright/test'
import { PASS, watcher } from './helpers.ts'

test('de punta a punta: cuenta, registro, perfiles, lista y enlace', async ({ page, isMobile }) => {
  test.setTimeout(60_000)
  const errors: string[] = []
  watcher(errors)(page)
  const fits = async (name: string) =>
    expect
      .soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name)
      .toBeLessThanOrEqual(0)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sabe siempre en qué vas')
  await fits('landing')
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('ana')
  await page.getByLabel(/^Contraseña/).fill(PASS)
  await page.getByRole('button', { name: 'Crear cuenta' }).click()
  await expect(page.getByRole('heading', { name: '¿En qué vas?' })).toBeVisible()

  // Registrar, con formulario y con un toque.
  await page.goto('/buscar')
  await page.getByRole('button', { name: 'Agregar a mano' }).click()
  const d = page.getByRole('dialog')
  await d.getByLabel('Título').fill('Vagabond')
  await d.getByLabel('Tipo').selectOption('manga')
  await d.getByLabel('Total de').fill('327')
  await d.getByRole('button', { name: 'Agregar' }).click()
  await page.getByRole('button', { name: 'Con detalles' }).click()
  await d.getByLabel('Capítulo').fill('10')
  await d.getByRole('button', { name: 'Otra fecha' }).click()
  await d.getByLabel('Fecha y hora').fill('2026-01-05T20:30')
  await d.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.locator('.where')).toHaveText('Voy en el capítulo 10')
  await page.goto('/')
  await page.getByRole('button', { name: 'Ya leí Cap. 11' }).click()
  await expect(page.locator('.lead .where')).toHaveText('Voy en el capítulo 11')
  await fits('inicio')

  // Una lista y su enlace.
  await page.goto('/biblioteca')
  await page.locator('.tile').click()
  await page.getByRole('button', { name: 'Más opciones' }).click()
  await page.getByRole('button', { name: 'Agregar a una lista' }).click()
  await d.getByLabel('Lista nueva').fill('Favoritos')
  await d.getByRole('button', { name: 'Crear y agregar' }).click()
  await expect(d.getByLabel('Favoritos')).toBeChecked()
  await d.getByRole('button', { name: 'Listo' }).click()
  await page.getByRole('link', { name: 'Favoritos' }).click()
  await page.getByRole('button', { name: 'Compartir' }).click()
  await d.getByRole('button', { name: 'Crear enlace' }).click()
  const link = (await d.locator('.code').textContent())!
  await page.goto(link)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Favoritos')
  await fits('enlace')

  // Perfiles.
  await page.goto('/ajustes?ver=perfil')
  await page.getByRole('button', { name: 'Agregar persona' }).click()
  await d.getByLabel('Nombre').fill('Luis')
  await d.getByRole('button', { name: 'Guardar' }).click()
  await page.getByLabel('Este es un equipo de la casa').check()
  await expect(page.getByText('Aquí se preguntará quién eres al abrir')).toBeVisible()
  await fits('perfil')
  await page.locator(isMobile ? '.topbar .menu > button' : '.whoami').click()
  await page.getByRole('button', { name: 'Cambiar de perfil' }).click()
  await expect(page.getByRole('heading', { name: '¿Quién eres?' })).toBeVisible()
  await page.getByRole('button', { name: 'Luis' }).click()
  await expect(page.getByRole('heading', { name: '¿En qué vas?' })).toBeVisible()
  for (const path of ['/hoy', '/numeros', '/diario', '/por-confirmar', '/biblioteca?ver=listas']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await fits(path)
  }
  expect(errors).toEqual([])
})
