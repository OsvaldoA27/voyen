import type { ColumnMap, SheetField, SheetInfo } from '../../../server/transfer/sheet.ts'
import { CaretRight } from '@phosphor-icons/react'
import { Select } from '../ui/Select.tsx'
import { t } from '../../lib/i18n.ts'
import { kindName } from '../../lib/kinds.ts'
import { KINDS } from '../../pages/search.tsx'

const LABEL: Record<SheetField, () => string> = {
  title: () => t('Título', 'Title'),
  kind: () => t('Tipo', 'Type'),
  date: () => t('Fecha', 'Date'),
  status: () => t('Estado', 'Status'),
  rating: () => t('Calificación', 'Rating'),
  creator: () => t('Autor o dirección', 'Author or director'),
  year: () => t('Año', 'Year'),
  season: () => t('Temporada', 'Season'),
  number: () => t('Episodio, capítulo o página', 'Episode, chapter or page'),
  total: () => t('Total', 'Total'),
  minutes: () => t('Minutos', 'Minutes'),
  platform: () => t('Dónde', 'Where'),
  notes: () => t('Notas', 'Notes'),
  tags: () => t('Etiquetas', 'Tags'),
  imdb: () => t('Número de IMDb', 'IMDb number'),
}
/** Qué columna es qué. Cada cambio vuelve a leer la hoja y se ve en los ejemplos. */
export function SheetColumns({
  s,
  busy,
  change,
}: {
  s: SheetInfo
  busy: boolean
  change: (o: { map?: ColumnMap; kind?: string }) => void
}) {
  const pick = (f: SheetField) => (
    <Select
      key={f}
      label={LABEL[f]()}
      value={s.map[f] ?? ''}
      disabled={busy}
      onPick={v => {
        const { [f]: _, ...rest } = s.map
        change({ map: v ? { ...rest, [f]: v } : rest })
      }}
      options={[...(f === 'title' ? [] : [['', t('No viene', 'Not included')] as const]), ...s.columns]}
    />
  )
  const main: SheetField[] = ['title', 'kind', 'date', 'status', 'rating'],
    rest = (Object.keys(LABEL) as SheetField[]).filter(f => !main.includes(f))
  return (
    <div className="stack">
      <div className="fields">
        {main.map(pick)}
        {s.needsKind && (
          <Select
            label={t('Lo que no dice su tipo es', 'What has no type is')}
            value={s.kind}
            disabled={busy}
            onPick={kind => change({ kind })}
            options={KINDS.map(k => [k, kindName(k)] as const)}
          />
        )}
      </div>
      {s.badDates > 0 && (
        <p>
          {t(
            s.badDates === 1
              ? 'Hay 1 fecha que no se entiende. Se importa sin fecha.'
              : `Hay ${s.badDates} fechas que no se entienden. Se importan sin fecha.`,
            s.badDates === 1
              ? '1 date cannot be read. It is imported without a date.'
              : `${s.badDates} dates cannot be read. They are imported without a date.`,
          )}
        </p>
      )}
      <details className="fold">
        <summary>
          <CaretRight size={16} className="caret" aria-hidden />
          {t('Más columnas', 'More columns')}
        </summary>
        <div className="fields" style={{ marginTop: 12 }}>
          {rest.map(pick)}
        </div>
      </details>
    </div>
  )
}
