// Capturas de la landing. Levanta un Voyen temporal con obras de dominio público, para poder publicarlas.
// Uso: npm run build && npm run shots
import { spawn } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { chromium } from '@playwright/test'
import sharp from 'sharp'

const PORT = 4796,
  base = `http://127.0.0.1:${PORT}`,
  dir = mkdtempSync(join(tmpdir(), 'voyen-shots-')),
  user = { username: 'demo', password: 'capturas-de-landing' }
const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.ts'], {
  env: { ...process.env, DATA_DIR: dir, PORT: String(PORT), NO_JOBS: '1' },
  stdio: ['ignore', 'ignore', 'inherit'],
})
let browser
try {
  for (let i = 0; !(await fetch(`${base}/api/health`).catch(() => null))?.ok; i++) {
    if (i > 50) throw new Error('El servidor temporal no arrancó')
    await new Promise(r => setTimeout(r, 100))
  }
  await fetch(`${base}/api/setup`, { method: 'POST', headers: json(), body: JSON.stringify({ ...user, tz: 'UTC' }) })
  const { token } = await call('/login', { ...user, device: 'capturas' })
  const auth = { authorization: `Bearer ${token}` }
  // [portada, tipo, título, autor, año, total, avance, estado, plataforma, veces por semana]
  const WORKS = [
    ['fantasma', 'movie', 'El fantasma de la ópera', 'Rupert Julian', 1925, null, 1, 'done', 'Filmoteca'],
    ['bagdad', 'movie', 'El ladrón de Bagdad', 'Raoul Walsh', 1924, null, 0, 'planned'],
    ['mundo', 'movie', 'El mundo perdido', 'Harry O. Hoyt', 1925, null, 0, 'planned'],
    ['kid', 'movie', 'El chico', 'Charles Chaplin', 1921, null, 0, 'planned'],
    ['sherlockjr', 'movie', 'Sherlock Jr.', 'Buster Keaton', 1924, null, 0, 'planned'],
    ['caligari', 'movie', 'El gabinete del doctor Caligari', 'Robert Wiene', 1920, null, 0, 'planned'],
    ['quijote', 'book', 'Don Quijote de la Mancha', 'Miguel de Cervantes', 1605, 863, 512, 'active', 'Papel'],
    ['oz', 'book', 'El maravilloso mago de Oz', 'L. Frank Baum', 1900, 259, 74, 'active', 'Kindle'],
    ['hokusai', 'manga', 'Hokusai Manga', 'Katsushika Hokusai', 1814, 15, 7, 'active', 'Biblioteca'],
    ['nemo', 'comic', 'Little Nemo in Slumberland', 'Winsor McCay', 1905, 549, 212, 'active', 'Web'],
    ['tesoro', 'book', 'La isla del tesoro', 'Robert Louis Stevenson', 1883, 292, 118, 'active', 'Papel'],
    ['dracula', 'book', 'Drácula', 'Bram Stoker', 1897, 390, 132, 'active', 'Kindle'],
    ['vampires', 'tv', 'Les Vampires', 'Louis Feuillade', 1915, 10, 6, 'active', 'Filmoteca'],
  ]
  const RATINGS = [4, 4.5, 3.5, 4, 5, 4.5]
  const art = []
  for (const [i, [cover, kind, title, creator, year, total, at, status, platform]] of WORKS.entries()) {
    const { id } = await call('/works', { manual: { kind, title, creator, year, total }, status }, auth)
    art.push([id, cover])
    const steps = kind === 'movie' ? at : Math.min(at, 48)
    for (let s = 1; s <= steps; s++) {
      const day = new Date(Date.now() - ((steps - s) * (4 + (i % 4)) + (WORKS.length - i) / 6) * 864e5)
      const number = kind === 'movie' ? undefined : Math.round((at * s) / steps)
      const rating = kind === 'tv' ? RATINGS[s - 1] : undefined
      await call(`/works/${id}/events`, { number, platform, rating, at: day.toISOString() }, auth)
    }
  }
  mkdirSync(join(dir, 'covers'), { recursive: true })
  const db = new DatabaseSync(join(dir, 'voyen.db'))
  for (const [id, cover] of art) {
    copyFileSync(`public/landing/art/${cover}.jpg`, join(dir, 'covers', `${id}.jpg`))
    db.prepare('update works set cover_file=? where id=?').run(`${id}.jpg`, id)
  }
  // Los diez episodios reales, para que se vea la lista de una temporada.
  const EPISODES = [
    ['La cabeza cortada', 33],
    ['La sortija que mata', 15],
    ['El criptograma rojo', 40],
    ['El espectro', 30],
    ['La fuga del muerto', 35],
    ['Los ojos que fascinan', 53],
    ['Satanás', 42],
    ['El amo del rayo', 50],
    ['El hombre de los venenos', 48],
    ['Las bodas sangrientas', 55],
  ]
  const series = art.find(([, cover]) => cover === 'vampires')[0]
  for (const [i, [title, runtime]] of EPISODES.entries())
    db.prepare('insert or replace into units(work_id,season,number,title,runtime,air_date) values(?,1,?,?,?,?)').run(
      series,
      i + 1,
      title,
      runtime,
      i < 2 ? '1915-11-13' : `1916-0${Math.min(6, i - 1)}-08`,
    )
  // Duraciones reales, para "¿Qué vemos hoy?".
  for (const [cover, runtime] of [
    ['bagdad', 149],
    ['mundo', 106],
    ['kid', 68],
    ['sherlockjr', 45],
    ['caligari', 74],
  ])
    db.prepare('update works set runtime=? where id=?').run(runtime, art.find(a => a[1] === cover)[0])
  db.prepare("update users set name='Ana' where id=1").run()

  // Otra persona en casa, con pendientes en común, y una lista con su enlace.
  const login = await fetch(`${base}/api/login`, { method: 'POST', headers: json(), body: JSON.stringify(user) }),
    session = { cookie: login.headers.get('set-cookie').split(';')[0] },
    lucia = { username: 'lucia', password: user.password }
  await call('/profiles', { name: 'Lucía', role: 'member', color: 1, ...lucia }, session)
  const other = { authorization: `Bearer ${(await call('/login', { ...lucia, device: 'capturas' })).token}` }
  for (const [title, year] of [
    ['El chico', 1921],
    ['Sherlock Jr.', 1924],
    ['El mundo perdido', 1925],
  ])
    await call('/works', { manual: { kind: 'movie', title, year }, status: 'planned' }, other)
  db.prepare("update users set settings=json_set(settings,'$.shareHome','planned')").run()
  db.close()
  const list = await call(
    '/lists',
    { name: 'Cine mudo para empezar', description: 'Cuatro películas cortas y un cuento largo.' },
    session,
  )
  for (const [cover, note] of [
    ['sherlockjr', 'Tres cuartos de hora sin un segundo de más'],
    ['kid', 'Con pañuelos'],
    ['caligari', 'De noche'],
    ['fantasma', ''],
    ['bagdad', 'Cuando quieras aventura'],
  ]) {
    const workId = art.find(a => a[1] === cover)[0]
    await call(`/lists/${list.id}/items`, { workId }, session)
    if (note) await call(`/lists/${list.id}/items/${workId}`, { note }, session, 'PATCH')
  }
  const share = await call('/shares', { kind: 'list', ref: list.id }, session)

  browser = await chromium.launch()
  await Promise.all(
    ['light', 'dark'].map(async colorScheme => {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        colorScheme,
        deviceScaleFactor: 1.5,
        serviceWorkers: 'block',
        locale: 'es-MX',
        reducedMotion: 'reduce',
      })
      const page = await context.newPage()
      if (colorScheme === 'dark') {
        await page.setViewportSize({ width: 1200, height: 630 })
        await page.goto(base)
        await page.waitForLoadState('networkidle')
        await page.evaluate(() => document.fonts.ready)
        await page.screenshot({ path: 'public/og.jpg', type: 'jpeg', quality: 80, scale: 'css' })
      }
      await page.goto(`${base}/entrar`)
      await page.fill('[name=username]', user.username)
      await page.fill('[name=password]', user.password)
      await page.click('button.main-action')
      await page.waitForSelector('.lead')
      // Con `part` se recorta esa parte de la página, para que se lea dentro de una celda.
      for (const [name, path, width, height, part, ready] of [
        ['inicio', '/', 1280, 800, '', '.shelf img'],
        ['movil', '/', 390, 760, '', '.shelf img'],
        ['obra', `/obra/${series}`, 1280, 800, '', 'h1'],
        ['biblioteca', '/biblioteca', 1280, 800, '', 'main img'],
        ['numeros', '/numeros', 1280, 800, '', '.heat'],
        ['hoy', '/hoy', 1280, 800, '', '.tile'],
        ['enlace', share.path, 780, 800, '', 'h1'],
        ['temporada', `/obra/${series}`, 1000, 1500, '.season', '.season'],
      ]) {
        await page.setViewportSize({ width, height })
        await page.goto(base + path)
        await page.waitForSelector(ready)
        await page.waitForLoadState('networkidle')
        if (name === 'hoy') {
          await page.getByRole('button', { name: 'Lucía' }).click()
          await page.getByText('Ana, Lucía').first().waitFor()
          await page.mouse.move(0, 0)
        }
        const box = part && (await page.locator(part).first().boundingBox())
        const png = await page.screenshot(
          box
            ? { clip: { x: box.x - 20, y: box.y, width: Math.min(box.width + 40, width - box.x + 20), height: 480 } }
            : {},
        )
        await sharp(png).webp({ quality: 80 }).toFile(`public/landing/${name}-${colorScheme}.webp`)
      }
    }),
  )
} finally {
  await browser?.close()
  server.kill()
  rmSync(dir, { recursive: true, force: true })
}

function json(extra) {
  return { 'content-type': 'application/json', ...extra }
}
async function call(path, body, headers, method = 'POST') {
  const r = await fetch(`${base}/api${path}`, { method, headers: json(headers), body: JSON.stringify(body) })
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`)
  return r.json()
}
