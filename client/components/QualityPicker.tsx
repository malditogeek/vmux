import { STILL_EVERY_SECONDS } from '../../shared/still.ts'
import { canPickUnder, LOW_CROWD_SIZE, STANDARD_CROWD_SIZE, STILLS_CROWD_SIZE, VIDEO_QUALITIES, VIDEO_SIZES, type QualityHold, type VideoQuality } from '../rtc/videoQuality.ts'

const NAMES: Record<VideoQuality, string> = { stills: 'Stills', low: 'Low', standard: 'Standard', high: 'High' }
const STILLS_DETAIL = { shown: `every ${STILL_EVERY_SECONDS}s`, spoken: `one photo every ${STILL_EVERY_SECONDS} seconds` }
const WHY_HELD: Record<QualityHold, string | null> = {
  none: null,
  standard: `Standard while ${STANDARD_CROWD_SIZE} or more are here.`,
  low: `Low while ${LOW_CROWD_SIZE} or more are here.`,
  stills: `Stills while ${STILLS_CROWD_SIZE} or more are here.`,
}

type QualityPickerProps = { quality: VideoQuality; hold?: QualityHold | undefined; onPick: (quality: VideoQuality) => void }
type QualityChoiceProps = { choice: VideoQuality; checked: boolean; pickable: boolean; onPick: (quality: VideoQuality) => void }

export function QualityPicker({ quality, hold = 'none', onPick }: QualityPickerProps) {
  const whyHeld = WHY_HELD[hold]
  return (
    <div class="quality-picker" role="radiogroup" aria-label="Video quality">
      {VIDEO_QUALITIES.map((choice) => (
        <QualityChoice key={choice} choice={choice} checked={choice === quality} pickable={canPickUnder(choice, hold)} onPick={onPick} />
      ))}
      {whyHeld && <p class="held">{whyHeld}</p>}
    </div>
  )
}

function QualityChoice({ choice, checked, pickable, onPick }: QualityChoiceProps) {
  const detail = detailOf(choice)
  return (
    <button type="button" role="radio" aria-checked={checked} aria-label={`${NAMES[choice]}, ${detail.spoken}`} disabled={!pickable} onClick={() => onPick(choice)}>
      <span class="mark" aria-hidden="true" />
      {NAMES[choice]}
      <span class="detail">{detail.shown}</span>
    </button>
  )
}

function detailOf(choice: VideoQuality): { shown: string; spoken: string } {
  if (choice === 'stills') return STILLS_DETAIL
  const size = `${VIDEO_SIZES[choice].height}p`
  return { shown: size, spoken: size }
}
