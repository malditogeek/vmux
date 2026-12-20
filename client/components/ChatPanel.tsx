import { useEffect, useRef, useState } from 'preact/hooks'
import { MAX_CHAT_LENGTH } from '../../shared/peerMessages.ts'
import type { ChatLine } from '../session/person.ts'
import { ChatText } from './ChatText.tsx'
import { Icon } from './Icon.tsx'

type ChatPanelProps = { lines: ChatLine[]; onSend: (text: string) => void; onRead: () => void; disabled?: boolean }

export function ChatPanel({ lines, onSend, onRead, disabled = false }: ChatPanelProps) {
  const [draft, setDraft] = useState('')
  const list = useRef<HTMLUListElement>(null)

  useEffect(() => {
    onRead()
    list.current?.lastElementChild?.scrollIntoView?.({ block: 'end' })
  }, [lines.at(-1)])

  const send = (event: Event) => {
    event.preventDefault()
    const text = draft.trim()
    if (!text) return
    onSend(text)
    setDraft('')
  }

  return (
    <section class="chat-panel" aria-label="Chat">
      <ul class="chat-lines" ref={list}>
        {lines.map((line, index) => (
          <li key={index} class={line.mine ? 'mine' : ''}>
            <span class="author">{line.author}</span>
            <ChatText text={line.text} />
          </li>
        ))}
      </ul>
      <form class="prompt" onSubmit={send}>
        <span class="sigil" aria-hidden="true">
          &gt;
        </span>
        <input
          aria-label="Message"
          value={draft}
          maxLength={MAX_CHAT_LENGTH}
          placeholder="Message"
          autoComplete="off"
          disabled={disabled}
          onInput={(event) => setDraft(event.currentTarget.value)}
        />
        <button type="submit" class="icon-button" aria-label="Send" data-tip="Send" disabled={disabled}>
          <Icon name="send" />
        </button>
      </form>
    </section>
  )
}
