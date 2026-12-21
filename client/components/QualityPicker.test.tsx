import { fireEvent, render, screen } from '@testing-library/preact'
import { describe, expect, it, vi } from 'vitest'
import { QualityPicker } from './QualityPicker.tsx'

const pickable = () => screen.getAllByRole('radio').filter((choice) => !(choice as HTMLButtonElement).disabled).map((choice) => choice.getAttribute('aria-label'))

describe('quality picker', () => {
  it('offers stills and three video qualities with their sizes', () => {
    render(<QualityPicker quality="standard" onPick={() => {}} />)
    const choices = screen.getAllByRole('radio').map((choice) => choice.getAttribute('aria-label'))
    expect(screen.getByRole('radiogroup', { name: 'Video quality' })).toBeTruthy()
    expect(choices).toEqual(['Stills, one photo every 3 seconds', 'Low, 360p', 'Standard, 720p', 'High, 1080p'])
    expect(screen.getByRole('radio', { name: 'Stills, one photo every 3 seconds' }).textContent).toBe('Stillsevery 3s')
  })

  it('marks the quality in use', () => {
    render(<QualityPicker quality="high" onPick={() => {}} />)
    const checked = screen.getAllByRole('radio').map((choice) => choice.getAttribute('aria-checked'))
    expect(checked).toEqual(['false', 'false', 'false', 'true'])
  })

  it('picks another quality', () => {
    const onPick = vi.fn()
    render(<QualityPicker quality="standard" onPick={onPick} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Stills, one photo every 3 seconds' }))
    expect(onPick).toHaveBeenCalledWith('stills')
  })

  it('says nothing about a crowd in a small room', () => {
    render(<QualityPicker quality="high" onPick={() => {}} />)
    expect(screen.queryByText(/while \d+ or more are here/)).toBeNull()
    expect(pickable()).toHaveLength(4)
  })

  it('holds video at standard in a small crowd and says why, but lets you go lower', () => {
    render(<QualityPicker quality="standard" hold="standard" onPick={() => {}} />)
    expect(pickable()).toEqual(['Stills, one photo every 3 seconds', 'Low, 360p', 'Standard, 720p'])
    expect(screen.getByText('Standard while 4 or more are here.')).toBeTruthy()
  })

  it('holds video at low in a crowd and says why, but still lets you go down to stills', () => {
    const onPick = vi.fn()
    render(<QualityPicker quality="low" hold="low" onPick={onPick} />)
    fireEvent.click(screen.getByRole('radio', { name: 'High, 1080p' }))
    expect(onPick).not.toHaveBeenCalled()
    expect(pickable()).toEqual(['Stills, one photo every 3 seconds', 'Low, 360p'])
    expect(screen.getByText('Low while 6 or more are here.')).toBeTruthy()
  })

  it('holds everyone at stills in a big room and says why', () => {
    render(<QualityPicker quality="stills" hold="stills" onPick={() => {}} />)
    expect(pickable()).toEqual([])
    expect(screen.getByText('Stills while 9 or more are here.')).toBeTruthy()
  })
})
