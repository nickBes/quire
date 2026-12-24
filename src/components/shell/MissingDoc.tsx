// OWNER: shell (lead). Shown when a step route points at a document that no longer exists.
import { FileQuestion } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useT } from '@/i18n'
import { navigate, paths } from '../nav'
import { SignBand } from './StepShell'

export function MissingDoc() {
  const t = useT('common')
  return (
    <div class="flex min-h-dvh flex-col">
      <SignBand title={t('appName')} onBack={() => navigate(paths.library())} />
      <main class="grid flex-1 place-items-center p-6 text-center">
        <div>
          <FileQuestion className="mx-auto size-10 text-muted-foreground" aria-hidden="true" />
          <p class="mt-3 text-lg">{t('notFound')}</p>
          <Button size="touch" className="mt-5" onClick={() => navigate(paths.library(), { replace: true })}>
            {t('backToLibrary')}
          </Button>
        </div>
      </main>
    </div>
  )
}
