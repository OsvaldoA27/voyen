import { expect, test, type Page } from '@playwright/test'
import { gzipSync } from 'node:zlib'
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

const play = (min: number, track: string, artist: string, album: string) => ({
  ts: new Date(Date.now() - min * 6e4).toISOString(),
  ms_played: 200_000,
  master_metadata_track_name: track,
  master_metadata_album_artist_name: artist,
  master_metadata_album_album_name: album,
})
const upload = async (service: string, files: { name: string; body: unknown }[]) => {
  await page.goto('/ajustes?ver=datos')
  await page.getByRole('button', { name: service, exact: true }).click()
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(
      files.map(f => ({
        name: f.name,
        mimeType: 'application/octet-stream',
        buffer: Buffer.isBuffer(f.body) ? f.body : Buffer.from(JSON.stringify(f.body)),
      })),
    )
}

test('sin música no estorba en el menú y la página dice cómo empezar', async () => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Biblioteca' }).first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Música' })).toHaveCount(0)
  await page.goto('/musica')
  await expect(page.getByRole('heading', { name: 'Aquí va lo que escuchas' })).toBeVisible()
  await check('música vacía', page)
})
test('historial de Spotify en varios archivos: vista previa, importar y verlo', async () => {
  await upload('Spotify', [
    {
      name: 'Streaming_History_Audio_1.json',
      body: [play(60, 'Reckoner', 'Radiohead', 'In Rainbows'), play(70, 'Nude', 'Radiohead', 'In Rainbows')],
    },
    { name: 'Streaming_History_Audio_2.json', body: [play(5000, 'Puente', 'Gustavo Cerati', 'Bocanada')] },
  ])
  await expect(page.getByText('3 canciones escuchadas de 2 artistas')).toBeVisible()
  await page.getByRole('button', { name: /^Importar/ }).click()
  await expect(page.getByText('Se importaron 3 registros')).toBeVisible()
  await page.getByRole('link', { name: 'Música' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Tu mes sonó a Radiohead' })).toBeVisible()
  await expect(page.getByText('In Rainbows').first()).toBeVisible()
  await check('música', page)
})
test('un reproductor envía: aparece sola en la página', async () => {
  const { token } = await (await page.request.post('/api/tokens', { data: { name: 'Reproductor' } })).json()
  const track_metadata = { track_name: 'Jóga', artist_name: 'Björk', additional_info: { duration_ms: 305_000 } }
  for (const x of [
    { listen_type: 'playing_now', payload: [{ track_metadata }] },
    { listen_type: 'single', payload: [{ listened_at: Math.floor(Date.now() / 1000) - 400, track_metadata }] },
  ])
    expect(
      (
        await page.request.post('/api/listenbrainz/1/submit-listens', {
          data: x,
          headers: { authorization: `Token ${token}` },
        })
      ).status(),
    ).toBe(200)
  await page.goto('/musica')
  await expect(page.getByRole('status').filter({ hasText: 'Suena ahora' })).toContainText('Jóga, Björk')
  await expect(page.getByRole('listitem').filter({ hasText: 'Jóga' }).last()).toBeVisible()
})
test('un artista, y quitar lo que no fuiste tú', async () => {
  await page.getByRole('link', { name: 'Radiohead' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Radiohead' })).toBeVisible()
  await expect(page.locator('.log')).toHaveCount(2)
  await check('artista', page)
  await page.getByRole('button', { name: 'Opciones de Nude' }).click()
  await page.getByRole('button', { name: 'Quitar este registro' }).click()
  await expect(page.getByText('Registro quitado')).toBeVisible()
  await expect(page.locator('.log')).toHaveCount(1)
})
test('un archivo comprimido se lee sin descomprimirlo', async () => {
  const xml =
    '<?xml version="1.0"?><myanimelist><myinfo><user_export_type>1</user_export_type></myinfo><anime><series_animedb_id>1</series_animedb_id><series_title>Cowboy Bebop</series_title><series_episodes>26</series_episodes><my_watched_episodes>3</my_watched_episodes><my_status>Watching</my_status></anime></myanimelist>'
  await upload('MyAnimeList', [{ name: 'animelist.xml.gz', body: gzipSync(xml) }])
  await expect(page.getByText(/de 1 obra/)).toBeVisible()
})
test('conexiones de música: ayuda y error claro', async () => {
  await page.goto('/ajustes?ver=conexiones')
  const box = page.locator('#musica')
  await expect(box.getByText('/api/listenbrainz/1/submit-listens')).toBeVisible()
  await box.getByRole('button', { name: 'Last.fm' }).click()
  await box.getByLabel('Usuario de Last.fm').fill('ana')
  await box.getByLabel('Clave de API').fill('corta')
  await box.getByRole('button', { name: 'Conectar' }).click()
  await expect(page.getByText(/Clave no válida/)).toBeVisible()
  await check('conexiones', page)
})
