import { useEffect, useState } from 'preact/hooks'
import { IconButton } from './IconButton.tsx'

const COPIED_FOR_MS = 2000

type CopyButtonProps = { text: string; label: string; copyText: (text: string) => Promise<void> }

export function CopyButton({ text, label, copyText }: CopyButtonProps) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const forget = setTimeout(() => setCopied(false), COPIED_FOR_MS)
    return () => clearTimeout(forget)
  }, [copied])

  const copy = async () => {
    await copyText(text)
    setCopied(true)
  }

  return <IconButton icon={copied ? 'check' : 'copy'} label={copied ? 'Copied' : label} onClick={() => void copy()} />
}
