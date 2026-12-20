import { render, screen, waitFor } from '@testing-library/preact'
import { act } from 'preact/test-utils'
import { describe, expect, it } from 'vitest'
import { asMediaStream, FakeMediaStream } from '../testing/fakeRtc.ts'
import { fakeMicMeter } from '../testing/fakeMicMeter.ts'
import { MicLevel } from './MicLevel.tsx'

const microphone = (id: string) => asMediaStream(new FakeMediaStream(id, ['audio']))

describe('microphone level', () => {
  it('is silent until the microphone hears something', () => {
    const meter = fakeMicMeter()
    render(<MicLevel stream={microphone('mic')} meter={meter.measure} />)
    expect(screen.getByRole('meter', { name: 'Microphone level' }).getAttribute('aria-valuenow')).toBe('0')
  })

  it('lights up as far as the sound is loud', () => {
    const meter = fakeMicMeter()
    const { container } = render(<MicLevel stream={microphone('mic')} meter={meter.measure} />)
    act(() => meter.hear(0.5))
    expect(screen.getByRole('meter').getAttribute('aria-valuenow')).toBe('50')
    expect(container.querySelectorAll('.segment')).toHaveLength(12)
    expect(container.querySelectorAll('.segment.lit')).toHaveLength(6)
  })

  it('listens to the stream it is given', () => {
    const meter = fakeMicMeter()
    const stream = microphone('mic')
    render(<MicLevel stream={stream} meter={meter.measure} />)
    expect(meter.listeningTo).toEqual([stream])
  })

  it('stops listening once it is gone', async () => {
    const meter = fakeMicMeter()
    const { unmount } = render(<MicLevel stream={microphone('mic')} meter={meter.measure} />)
    unmount()
    await waitFor(() => expect(meter.listeningTo).toEqual([]))
  })
})
