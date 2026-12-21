import { useEffect, useRef, useState } from 'preact/hooks'

const SIDES = [0, 1] as const
type Side = (typeof SIDES)[number]

export function StillView({ still, label }: { still: Blob | null; label: string }) {
  const canvases = useRef<Array<HTMLCanvasElement | null>>([null, null])
  const shown = useRef<Side>(0)
  const [front, setFront] = useState<Side>(0)

  useEffect(() => {
    if (!still || typeof createImageBitmap !== 'function') return
    let wanted = true
    const back: Side = shown.current === 0 ? 1 : 0
    createImageBitmap(still)
      .then((picture) => {
        const canvas = canvases.current[back]
        if (wanted && canvas) paint(canvas, picture)
        picture.close()
        if (!wanted || !canvas) return
        shown.current = back
        setFront(back)
      })
      .catch(() => {})
    return () => {
      wanted = false
    }
  }, [still])

  return (
    <div class="still" role="img" aria-label={label}>
      {SIDES.map((side) => (
        <canvas key={side} ref={(canvas) => {
            canvases.current[side] = canvas
          }} class={side === front ? 'front' : undefined} />
      ))}
    </div>
  )
}

function paint(canvas: HTMLCanvasElement, picture: ImageBitmap): void {
  canvas.width = picture.width
  canvas.height = picture.height
  canvas.getContext('2d')?.drawImage(picture, 0, 0)
}
