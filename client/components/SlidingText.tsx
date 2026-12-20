import { useEffect, useRef, useState } from 'preact/hooks'

export function SlidingText({ text }: { text: string }) {
  const room = useRef<HTMLSpanElement>(null)
  const words = useRef<HTMLSpanElement>(null)
  const [hidden, setHidden] = useState(0)

  useEffect(() => {
    const measure = () => setHidden(Math.max(0, (words.current?.offsetWidth ?? 0) - (room.current?.clientWidth ?? 0)))
    const resizes = new ResizeObserver(measure)
    if (room.current) resizes.observe(room.current)
    if (words.current) resizes.observe(words.current)
    measure()
    return () => resizes.disconnect()
  }, [text])

  return (
    <span ref={room} class="sliding" data-slides={hidden > 0 ? '' : undefined} style={{ '--slide-by': `${-hidden}px` }}>
      <span ref={words}>{text}</span>
    </span>
  )
}
