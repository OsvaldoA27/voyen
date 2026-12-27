import { expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'

export const PASS = 'clave-larga-123'
/** Junta los errores de consola que no son respuestas esperadas del servidor. */
export const watcher = (errors: string[]) => (p: Page) => {
  p.on('pageerror', e => errors.push(String(e)))
  p.on('console', m => {
    if (m.type() === 'error' && !/status of 4(0[1349]|22)/.test(m.text())) errors.push(m.text())
  })
}
/** Accesibilidad en los dos temas y sin desbordar en un teléfono. */
export const check = async (name: string, on: Page) => {
  await on.waitForTimeout(400)
  for (const colorScheme of ['light', 'dark'] as const) {
    await on.emulateMedia({ colorScheme })
    await on.waitForTimeout(200)
    const r = await new AxeBuilder({ page: on }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
    expect
      .soft(r.violations.map(v => `${name} ${colorScheme}: ${v.id} ${v.nodes.map(n => n.target).slice(0, 3)}`))
      .toEqual([])
  }
  const size = on.viewportSize()!
  await on.setViewportSize({ width: 360, height: 740 })
  expect.soft(await on.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(0)
  await on.setViewportSize(size)
}
