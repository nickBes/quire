import { render } from 'preact'
import './index.css'
import { App } from './app.tsx'
import { toast } from './components/toast'
import { registerPwa } from './pwa'
import { translate } from './i18n'

render(<App />, document.getElementById('app')!)

registerPwa({
  onOfflineReady: () => toast(translate('common', 'offlineReady')),
})
