import { useEffect, useRef, useState } from 'preact/hooks'
import { roomNameFrom } from '../../shared/roomName.ts'

export function JoinRoomForm({ onJoin }: { onJoin: (roomName: string) => void }) {
  const [input, setInput] = useState('')
  const [invalid, setInvalid] = useState(false)
  const field = useRef<HTMLInputElement>(null)

  useEffect(() => field.current?.focus(), [])

  const join = (event: Event) => {
    event.preventDefault()
    const roomName = roomNameFrom(input)
    setInvalid(roomName === null)
    if (roomName) onJoin(roomName)
  }

  return (
    <form class="join-room" onSubmit={join}>
      <label class="label" for="chat-id">
        Chat ID
      </label>
      <div class="prompt">
        <span class="sigil" aria-hidden="true">
          &gt;
        </span>
        <input
          ref={field}
          id="chat-id"
          value={input}
          placeholder="k3fp-9xqa-m2tc"
          autoCapitalize="none"
          autoComplete="off"
          spellcheck={false}
          onInput={(event) => setInput(event.currentTarget.value)}
        />
        <button type="submit">Join</button>
      </div>
      {invalid && <p class="form-error">That's not a chat ID.</p>}
    </form>
  )
}
