import { VIDEO_QUALITIES, VIDEO_SIZES, type VideoQuality } from '../rtc/videoQuality.ts'

const NAMES: Record<VideoQuality, string> = { low: 'Low', standard: 'Standard', high: 'High' }

type QualityPickerProps = { quality: VideoQuality; onPick: (quality: VideoQuality) => void }

export function QualityPicker({ quality, onPick }: QualityPickerProps) {
  return (
    <div class="quality-picker" role="radiogroup" aria-label="Video quality">
      {VIDEO_QUALITIES.map((choice) => (
        <QualityChoice key={choice} choice={choice} checked={choice === quality} onPick={onPick} />
      ))}
    </div>
  )
}

function QualityChoice({ choice, checked, onPick }: { choice: VideoQuality; checked: boolean; onPick: (quality: VideoQuality) => void }) {
  const size = `${VIDEO_SIZES[choice].height}p`
  return (
    <button type="button" role="radio" aria-checked={checked} aria-label={`${NAMES[choice]}, ${size}`} onClick={() => onPick(choice)}>
      <span class="mark" aria-hidden="true" />
      {NAMES[choice]}
      <span class="detail">{size}</span>
    </button>
  )
}
