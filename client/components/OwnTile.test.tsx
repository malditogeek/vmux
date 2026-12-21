import { fireEvent, render, screen, waitFor } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { ana, createFixture } from '../testing/sessionFixture.ts'
import { OwnTile } from './OwnTile.tsx'

async function ownTileWithCameras(count: number) {
  const fixture = createFixture()
  fixture.cameras.count = count
  const session = fixture.sessionFor(ana)
  await session.startMedia()
  render(<OwnTile session={session} />)
  return session
}

const switchCameraButton = () => screen.queryByRole('button', { name: 'Switch camera' })
const ownTile = () => screen.getByRole('region', { name: 'You' })

describe('own tile', () => {
  it('offers to switch camera on a device with another camera', async () => {
    await ownTileWithCameras(2)
    expect(switchCameraButton()).not.toBeNull()
  })

  it('offers no switch with a single camera', async () => {
    await ownTileWithCameras(1)
    expect(switchCameraButton()).toBeNull()
  })

  it('mirrors the front camera', async () => {
    await ownTileWithCameras(2)
    expect(ownTile().hasAttribute('data-mirrored')).toBe(true)
  })

  it('switches to the back camera when asked, and stops mirroring', async () => {
    const session = await ownTileWithCameras(2)
    fireEvent.click(switchCameraButton()!)
    await waitFor(() => expect(session.cameraFacing.value).toBe('environment'))
    await waitFor(() => expect(ownTile().hasAttribute('data-mirrored')).toBe(false))
  })
})
