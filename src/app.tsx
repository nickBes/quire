// OWNER: shell (lead). App shell + hash router. Screens live in src/screens, shared widgets in src/components.
import { useEffect } from 'preact/hooks'
import { DirectionProvider } from '@base-ui/react/direction-provider'
import { useLang } from '@/i18n'
import { ConfirmHost } from './components/confirm'
import { useRoute } from './components/nav'
import { Toasts } from './components/toast'
import { AdjustScreen } from './screens/Adjust'
import { ExportScreen } from './screens/Export'
import { FilterScreen } from './screens/Filter'
import { LibraryScreen } from './screens/Library'
import { ScanScreen } from './screens/Scan'

export function App() {
  const route = useRoute()
  const lang = useLang()
  const routeKey = JSON.stringify(route)
  useEffect(() => window.scrollTo(0, 0), [routeKey])
  let screen
  switch (route.name) {
    case 'scan':
      screen = <ScanScreen key={route.id} docId={route.id} />
      break
    case 'adjust':
      screen = <AdjustScreen key={route.id + (route.pageId ?? '')} docId={route.id} pageId={route.pageId ?? ''} />
      break
    case 'filter':
      screen = <FilterScreen key={route.id} docId={route.id} />
      break
    case 'export':
      screen = <ExportScreen key={route.id} docId={route.id} />
      break
    default:
      screen = <LibraryScreen />
  }
  return (
    <DirectionProvider direction={lang === 'he' ? 'rtl' : 'ltr'}>
      {screen}
      <ConfirmHost />
      <Toasts />
    </DirectionProvider>
  )
}
