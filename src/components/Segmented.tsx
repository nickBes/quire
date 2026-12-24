// Segmented control (radio group) for small option sets.
type Opt<T extends string> = { id: T; label: string; hint?: string }

export function Segmented<T extends string>(props: { label: string; options: Opt<T>[]; value: T; onChange: (v: T) => void }) {
  const { options, value, onChange } = props
  const onKey = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const i = options.findIndex((o) => o.id === value)
    const next = options[(i + d + options.length) % options.length]
    onChange(next.id)
    const group = e.currentTarget as HTMLElement
    requestAnimationFrame(() => (group.querySelector('[aria-checked="true"]') as HTMLElement | null)?.focus())
  }
  return (
    <div class="field">
      <span class="field-label" id={`seg-${props.label}`}>
        {props.label}
      </span>
      <div class="segmented" role="radiogroup" aria-labelledby={`seg-${props.label}`} onKeyDown={onKey}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={o.id === value}
            tabIndex={o.id === value ? 0 : -1}
            class={o.id === value ? 'on' : ''}
            onClick={() => onChange(o.id)}
          >
            <span>{o.label}</span>
            {o.hint && <small>{o.hint}</small>}
          </button>
        ))}
      </div>
    </div>
  )
}
