import { useEffect, useRef, useState } from 'preact/hooks'
import { MAX_NAME_LENGTH } from '../../shared/personName.ts'
import { Icon } from './Icon.tsx'
import { SlidingText } from './SlidingText.tsx'

type EditableNameProps = { name: string; onRename: (name: string) => void }

export function EditableName({ name, onRename }: EditableNameProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const editing = useRef(false)
  const field = useRef<HTMLInputElement>(null)
  const isEditing = draft !== null

  useEffect(() => {
    field.current?.focus()
    field.current?.select()
  }, [isEditing])

  const startEditing = () => {
    editing.current = true
    setDraft(name)
  }

  const stopEditing = (newName: string | null) => {
    if (!editing.current) return
    editing.current = false
    setDraft(null)
    if (newName && newName !== name) onRename(newName)
  }

  const confirm = (event: Event) => {
    event.preventDefault()
    stopEditing(draft?.trim() ?? null)
  }

  if (draft === null) {
    return (
      <button type="button" class="name-tag" data-tip="Edit name" aria-label={`Edit name: ${name}`} onClick={startEditing}>
        <SlidingText text={name} />
        <Icon name="pencil" />
      </button>
    )
  }

  return (
    <form class="name-tag editing" onSubmit={confirm}>
      <input
        ref={field}
        aria-label="Your name"
        value={draft}
        size={Math.max(draft.length, 4)}
        maxLength={MAX_NAME_LENGTH}
        autoComplete="off"
        data-1p-ignore
        spellcheck={false}
        onInput={(event) => setDraft(event.currentTarget.value)}
        onBlur={confirm}
        onKeyDown={(event) => event.key === 'Escape' && stopEditing(null)}
      />
    </form>
  )
}
