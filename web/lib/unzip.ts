const inflate = async (data: BlobPart, format: CompressionFormat) =>
  new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream(format))).text()

/** Los textos de un .zip cuyo nombre cumple `want`. Los servicios entregan su exportación así, y nadie tiene por qué abrirla. */
async function unzip(file: File, want: RegExp) {
  const b = await file.arrayBuffer(),
    v = new DataView(b)
  // El índice está al final, después de un comentario de largo variable.
  let end = b.byteLength - 22
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) return []
  const out: { name: string; text: string }[] = []
  let p = v.getUint32(end + 16, true)
  for (let i = v.getUint16(end + 10, true); i > 0 && v.getUint32(p, true) === 0x02014b50; i--) {
    const method = v.getUint16(p + 10, true),
      size = v.getUint32(p + 20, true),
      nameLen = v.getUint16(p + 28, true),
      name = new TextDecoder().decode(new Uint8Array(b, p + 46, nameLen)),
      at = v.getUint32(p + 42, true)
    if (want.test(name) && (method === 0 || method === 8)) {
      const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true),
        raw = new Uint8Array(b, start, size)
      out.push({ name, text: method ? await inflate(raw, 'deflate-raw') : new TextDecoder().decode(raw) })
    }
    p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true)
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
}
/** Junta los archivos elegidos en un solo texto: listas JSON en una lista, líneas una tras otra. */
export async function readFiles(files: Iterable<File>, want: RegExp) {
  const texts: string[] = []
  for (const f of files)
    if (/\.zip$/i.test(f.name)) {
      const all = await unzip(f, want),
        // Lo mismo en dos formatos: con uno basta, y juntos no se podrían leer.
        sheets = all.filter(x => /\.csv$/i.test(x.name))
      texts.push(...(sheets.length ? sheets : all).map(x => x.text))
    } else if (/\.gz$/i.test(f.name)) texts.push(await inflate(await f.arrayBuffer(), 'gzip'))
    else texts.push(await f.text())
  if (texts.length < 2) return texts[0] ?? ''
  try {
    const lists = texts.map(x => JSON.parse(x) as unknown)
    if (lists.every(Array.isArray)) return JSON.stringify(lists.flat())
  } catch {
    /* no son listas JSON */
  }
  // Varias hojas iguales: el encabezado va una sola vez.
  const head = texts[0].split('\n', 1)[0]
  return texts
    .map((x, i) => (i && !head.startsWith('{') && x.startsWith(head) ? x.slice(head.length + 1) : x))
    .join('\n')
}
