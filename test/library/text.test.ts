import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stripHtml } from '../../server/core/text.ts'

test('texto de una fuente: sin etiquetas, ni siquiera anidadas', () => {
  assert.equal(stripHtml('<p>Uno &amp; dos</p><b>tres</b>'), 'Uno & dos\ntres')
  for (const s of ['<<b>script>hola', '<scr<b>ipt>hola</scr</b>ipt>']) assert.doesNotMatch(stripHtml(s)!, /<\w|<\//)
  assert.equal(stripHtml('3 < 5'), '3 < 5')
  assert.equal(stripHtml(null), null)
})
