// OWNER: ui agent. App shell + hash router. Screens live in src/screens, shared widgets in src/components.
import { useEffect } from 'preact/hooks'
import { ConfirmHost } from './components/confirm'
import { useRoute } from './components/nav'
import { Toasts } from './components/toast'
import { CropScreen } from './screens/Crop'
import { DocumentScreen } from './screens/Document'
import { ExportScreen } from './screens/Export'
import { LibraryScreen } from './screens/Library'

export function App() {
  const route = useRoute()
  const routeKey = JSON.stringify(route)
  useEffect(() => window.scrollTo(0, 0), [routeKey])
  let screen
  switch (route.name) {
    case 'doc':
      screen = <DocumentScreen key={route.id} docId={route.id} />
      break
    case 'crop':
      screen = <CropScreen key={route.pageId} docId={route.id} pageId={route.pageId} />
      break
    case 'export':
      screen = <ExportScreen key={route.id} docId={route.id} />
      break
    default:
      screen = <LibraryScreen />
  }
  return (
    <>
      {screen}
      <ConfirmHost />
      <Toasts />
    </>
  )
}
