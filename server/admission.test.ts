import { describe, expect, it } from 'vitest'
import { Admission } from './admission.ts'

const limits = { connections: 3, connectionsPerAddress: 2 }

describe('admission', () => {
  it('admits connections up to the cap for one address, then says that address has too many', () => {
    const admission = new Admission(limits)
    expect([admission.admit('1.1.1.1'), admission.admit('1.1.1.1'), admission.admit('1.1.1.1')]).toEqual(['admitted', 'admitted', 'addressFull'])
  })

  it('admits connections up to the total cap, then says the server is full', () => {
    const admission = new Admission(limits)
    const outcomes = ['1.1.1.1', '1.1.1.1', '2.2.2.2', '3.3.3.3'].map((address) => admission.admit(address))
    expect(outcomes).toEqual(['admitted', 'admitted', 'admitted', 'serverFull'])
  })

  it('frees a place when a socket leaves', () => {
    const admission = new Admission(limits)
    admission.admit('1.1.1.1')
    admission.admit('1.1.1.1')
    admission.release('1.1.1.1')
    expect(admission.admit('1.1.1.1')).toBe('admitted')
  })

  it('does not count refused connections', () => {
    const admission = new Admission(limits)
    admission.admit('1.1.1.1')
    admission.admit('1.1.1.1')
    admission.admit('1.1.1.1')
    expect(admission.admit('2.2.2.2')).toBe('admitted')
    expect(admission.admit('3.3.3.3')).toBe('serverFull')
  })

  it('forgets an address once all its connections left', () => {
    const admission = new Admission(limits)
    admission.admit('1.1.1.1')
    admission.release('1.1.1.1')
    admission.release('1.1.1.1')
    expect([admission.admit('1.1.1.1'), admission.admit('1.1.1.1'), admission.admit('1.1.1.1')]).toEqual(['admitted', 'admitted', 'addressFull'])
  })
})
