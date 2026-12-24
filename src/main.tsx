import { render } from 'preact'
import './index.css'
import { App } from './app.tsx'
import { toast } from './components/toast'
import { registerPwa } from './pwa'

render(<App />, document.getElementById('app')!)

registerPwa({
  onOfflineReady: () => toast('Ready to work offline'),
})
