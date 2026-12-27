import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFiles } from '../../web/lib/unzip.ts'

// Hecho con el zip del sistema: dos listas del historial y un archivo que no interesa.
const ZIP =
  'UEsDBAoAAAAAANZCm10AAAAAAAAAAAAAAAAjABwAU3BvdGlmeSBFeHRlbmRlZCBTdHJlYW1pbmcgSGlzdG9yeS9VVAkAAzQfMWs0HzFrdXgLAAEE9QEAAAQAAAAAUEsDBAoAAAAAANZCm11hwJEcCgAAAAoAAABBABwAU3BvdGlmeSBFeHRlbmRlZCBTdHJlYW1pbmcgSGlzdG9yeS9TdHJlYW1pbmdfSGlzdG9yeV9BdWRpb18yLmpzb25VVAkAAzQfMWs0HzFrdXgLAAEE9QEAAAQAAAAAW3siYSI6MX1dClBLAwQKAAAAAADWQptdj28kDgoAAAAKAAAAQgAcAFNwb3RpZnkgRXh0ZW5kZWQgU3RyZWFtaW5nIEhpc3RvcnkvU3RyZWFtaW5nX0hpc3RvcnlfQXVkaW9fMTAuanNvblVUCQADNB8xazQfMWt1eAsAAQT1AQAABAAAAABbeyJhIjoyfV0KUEsDBAoAAAAAANZCm12nQzL5BAAAAAQAAAAzABwAU3BvdGlmeSBFeHRlbmRlZCBTdHJlYW1pbmcgSGlzdG9yeS9SZWFkTWVGaXJzdC5qc29uVVQJAAM0HzFrNB8xa3V4CwABBPUBAAAEAAAAAFs5XQpQSwECHgMKAAAAAADWQptdAAAAAAAAAAAAAAAAIwAYAAAAAAAAABAA7UEAAAAAU3BvdGlmeSBFeHRlbmRlZCBTdHJlYW1pbmcgSGlzdG9yeS9VVAUAAzQfMWt1eAsAAQT1AQAABAAAAABQSwECHgMKAAAAAADWQptdYcCRHAoAAAAKAAAAQQAYAAAAAAABAAAApIFdAAAAU3BvdGlmeSBFeHRlbmRlZCBTdHJlYW1pbmcgSGlzdG9yeS9TdHJlYW1pbmdfSGlzdG9yeV9BdWRpb18yLmpzb25VVAUAAzQfMWt1eAsAAQT1AQAABAAAAABQSwECHgMKAAAAAADWQptdj28kDgoAAAAKAAAAQgAYAAAAAAABAAAApIHiAAAAU3BvdGlmeSBFeHRlbmRlZCBTdHJlYW1pbmcgSGlzdG9yeS9TdHJlYW1pbmdfSGlzdG9yeV9BdWRpb18xMC5qc29uVVQFAAM0HzFrdXgLAAEE9QEAAAQAAAAAUEsBAh4DCgAAAAAA1kKbXadDMvkEAAAABAAAADMAGAAAAAAAAQAAAKSBaAEAAFNwb3RpZnkgRXh0ZW5kZWQgU3RyZWFtaW5nIEhpc3RvcnkvUmVhZE1lRmlyc3QuanNvblVUBQADNB8xa3V4CwABBPUBAAAEAAAAAFBLBQYAAAAABAAEAPEBAADZAQAAAAA='
test('un .zip entrega solo los archivos que interesan, en orden y en una lista', async () => {
  const f = new File([Buffer.from(ZIP, 'base64')], 'my_spotify_data.zip')
  assert.equal(await readFiles([f], /streaming_?history[^/]*\.json$/i), '[{"a":1},{"a":2}]')
  assert.equal(await readFiles([f], /otra/), '')
  assert.equal(await readFiles([new File(['no es zip'], 'x.zip')], /./), '')
})
