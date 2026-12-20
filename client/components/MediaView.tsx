import { useEffect, useRef } from 'preact/hooks'

type MediaViewProps = { stream: MediaStream | null; kind: 'video' | 'audio'; muted?: boolean; className?: string; label: string }

export function MediaView({ stream, kind, muted = false, className, label }: MediaViewProps) {
  const element = useRef<HTMLVideoElement & HTMLAudioElement>(null)

  useEffect(() => {
    if (element.current) element.current.srcObject = stream
  }, [stream])

  if (kind === 'audio') return <audio ref={element} autoPlay aria-label={label} />
  return <video ref={element} class={className} autoPlay playsInline muted={muted} aria-label={label} />
}
