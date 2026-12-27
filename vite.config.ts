import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { crc32 } from 'node:zlib'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** Un .zip sin comprimir. Son pocos archivos chicos: no hace falta una dependencia. */
function zip(files: [name: string, data: Buffer][]) {
  const parts: Buffer[] = [],
    index: Buffer[] = []
  let at = 0
  for (const [name, data] of files) {
    const n = Buffer.from(name),
      meta = Buffer.alloc(26)
    // Versión 2.0, sin compresión, fecha fija (1 de enero de 2026) para que el archivo no cambie en cada compilación.
    meta.writeUInt16LE(20, 0)
    meta.writeUInt16LE(((2026 - 1980) << 9) | (1 << 5) | 1, 8)
    meta.writeUInt32LE(crc32(data), 10)
    meta.writeUInt32LE(data.length, 14)
    meta.writeUInt32LE(data.length, 18)
    meta.writeUInt16LE(n.length, 22)
    const tail = Buffer.alloc(14)
    tail.writeUInt32LE(at, 10)
    parts.push(Buffer.from('PK\x03\x04'), meta, n, data)
    index.push(Buffer.from('PK\x01\x02\x14\x00'), meta, tail.subarray(0, 14), n)
    at += 30 + n.length + data.length
  }
  const dir = Buffer.concat(index),
    end = Buffer.alloc(18)
  end.writeUInt16LE(files.length, 4)
  end.writeUInt16LE(files.length, 6)
  end.writeUInt32LE(dir.length, 8)
  end.writeUInt32LE(at, 12)
  return Buffer.concat([...parts, dir, Buffer.from('PK\x05\x06'), end])
}
/** La extensión se descarga del propio Voyen: quien la usa en otro equipo no tiene el código. */
const extension: Plugin = {
  name: 'voyen-extension',
  generateBundle() {
    const files = readdirSync('extension', { recursive: true, withFileTypes: true })
      .filter(f => f.isFile() && !f.name.startsWith('.'))
      .map(f => join(f.parentPath, f.name))
      .sort()
    this.emitFile({
      type: 'asset',
      fileName: 'voyen-extension.zip',
      source: zip(files.map(f => [`voyen-${f}`, readFileSync(f)])),
    })
  },
}

export default defineConfig({
  plugins: [react(), extension],
  server: {
    port: 4748,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:4747', '/voyen-extension.zip': 'http://127.0.0.1:4747' },
  },
  build: { target: 'es2022', assetsInlineLimit: 0 },
})
