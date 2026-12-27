import { useState } from 'react'
import { t } from '../../lib/i18n.ts'
import { Shot } from './Shot.tsx'

const stops = () => [
  {
    key: 'inicio',
    name: t('Inicio', 'Home'),
    text: t(
      'Arriba, lo que más conviene retomar: donde te quedaste, episodios nuevos, lo que está por terminar o lo que olvidaste.',
      'On top, what is most worth resuming: where you stopped, new episodes, what is nearly finished or what you forgot.',
    ),
  },
  {
    key: 'obra',
    name: t('Cada obra', 'Each title'),
    text: t(
      'Temporadas, avance, notas, calificación e historial completo, con un botón para abrirla donde la ves.',
      'Seasons, progress, notes, rating and full history, with a button to open it where you watch it.',
    ),
  },
  {
    key: 'biblioteca',
    name: t('Biblioteca', 'Library'),
    text: t(
      'Todo junto. Filtra por tipo, estado o etiqueta, o agrúpalo por plataforma o por saga.',
      'Everything together. Filter by type, status or tag, or group it by platform or saga.',
    ),
  },
  {
    key: 'numeros',
    name: t('Números', 'Stats'),
    text: t(
      'En qué se te va el tiempo, dónde, con quién, y cuánto te cuesta cada hora de tus suscripciones.',
      'Where your time goes, on what service, with whom, and what each hour of your subscriptions costs.',
    ),
  },
]

/** Recorrido por la app con capturas reales. Solo se descarga la que se está viendo. */
export function Tour({ mode }: { mode: 'dark' | 'light' }) {
  const all = stops(),
    [key, setKey] = useState('inicio'),
    now = all.find(s => s.key === key)!
  return (
    <div className="tour">
      <div className="stops">
        <h2>{t('Abres, ves en qué ibas y sigues', 'Open it, see where you were, carry on')}</h2>
        {all.map(s => (
          <button key={s.key} aria-pressed={s.key === key} onClick={() => setKey(s.key)}>
            <strong>{s.name}</strong>
            <span>{s.text}</span>
          </button>
        ))}
      </div>
      <Shot
        key={key}
        name={key}
        mode={mode}
        width={1280}
        height={800}
        alt={t(`Pantalla de Voyen: ${now.name}`, `Voyen screen: ${now.name}`)}
      />
    </div>
  )
}
