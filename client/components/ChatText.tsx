const WEB_ADDRESS = /https?:\/\/[^\s<>"']+/g

type Piece = { kind: 'text' | 'link'; value: string }

export function piecesOf(text: string): Piece[] {
  const pieces: Piece[] = []
  let position = 0
  for (const match of text.matchAll(WEB_ADDRESS)) {
    if (match.index > position) pieces.push({ kind: 'text', value: text.slice(position, match.index) })
    pieces.push({ kind: 'link', value: match[0] })
    position = match.index + match[0].length
  }
  if (position < text.length) pieces.push({ kind: 'text', value: text.slice(position) })
  return pieces
}

export function ChatText({ text }: { text: string }) {
  return (
    <span>
      {piecesOf(text).map((piece, index) =>
        piece.kind === 'link' ? (
          <a key={index} href={piece.value} target="_blank" rel="noopener noreferrer">
            {piece.value}
          </a>
        ) : (
          piece.value
        ),
      )}
    </span>
  )
}
