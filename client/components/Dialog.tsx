import type { ComponentChildren } from 'preact'
import { useEffect } from 'preact/hooks'
import { IconButton } from './IconButton.tsx'

type DialogProps = { title: string; wide?: boolean; onClose: () => void; children: ComponentChildren }

export function Dialog({ title, wide = false, onClose, children }: DialogProps) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return (
    <div class="backdrop" onClick={onClose}>
      <div class={wide ? 'dialog ticked wide' : 'dialog ticked'} role="dialog" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <header>
          <h2 class="label">{title}</h2>
          <IconButton icon="close" label="Close" tip={false} onClick={onClose} />
        </header>
        {children}
      </div>
    </div>
  )
}
