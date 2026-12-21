import { CROWD_SIZE, VIDEO_QUALITIES, VIDEO_SIZES, type VideoQuality } from '../rtc/videoQuality.ts'

const NAMES: Record<VideoQuality, string> = { low: 'Low', standard: 'Standard', high: 'High' }
const HELD_IN_A_CROWD = `Low while ${CROWD_SIZE} or more are here.`

type QualityPickerProps = { quality: VideoQuality; crowded?: boolean | undefined; onPick: (quality: VideoQuality) => void }
type QualityChoiceProps = { choice: VideoQuality; checked: boolean; held: boolean; onPick: (quality: VideoQuality) => void }

export function QualityPicker({ quality, crowded = false, onPick }: QualityPickerProps) {
  return (
    <div class="quality-picker" role="radiogroup" aria-label="Video quality">
      {VIDEO_QUALITIES.map((choice) => (
        <QualityChoice key={choice} choice={choice} checked={choice === quality} held={crowded} onPick={onPick} />
      ))}
      {crowded && <p class="held">{HELD_IN_A_CROWD}</p>}
    </div>
  )
}

function QualityChoice({ choice, checked, held, onPick }: QualityChoiceProps) {
  const size = `${VIDEO_SIZES[choice].height}p`
  return (
    <button type="button" role="radio" aria-checked={checked} aria-label={`${NAMES[choice]}, ${size}`} disabled={held} onClick={() => onPick(choice)}>
      <span class="mark" aria-hidden="true" />
      {NAMES[choice]}
      <span class="detail">{size}</span>
    </button>
  )
}
