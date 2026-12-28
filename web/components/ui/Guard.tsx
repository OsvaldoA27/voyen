import { Component, type ReactNode } from 'react'
import { t } from '../../lib/i18n.ts'
import { Failed } from './states.tsx'

/** Un error al dibujar una pantalla se queda en ella: el menú sigue ahí para irse a otra. */
export class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    return this.state.failed ? (
      <Failed
        error={new Error(t('Algo de esta pantalla no se pudo mostrar.', 'Something on this page could not be shown.'))}
        retry={() => location.reload()}
      />
    ) : (
      this.props.children
    )
  }
}
