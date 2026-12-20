import { describe, expect, it } from 'vitest'
import { certificateNamedIn, connectionFingerprints, type FingerprintSource } from './fingerprint.ts'

type StatsEntry = Record<string, unknown> & { id: string; type: string }

const sdpWith = (...fingerprints: string[]) => ['v=0', 's=-', ...fingerprints.map((fingerprint) => `a=fingerprint:${fingerprint}`), ''].join('\r\n')

const certificate = (id: string, fingerprint: string, fingerprintAlgorithm = 'sha-256'): StatsEntry => ({ id, type: 'certificate', fingerprint, fingerprintAlgorithm })

const transport = (id: string, localCertificateId: string, remoteCertificateId: string): StatsEntry => ({
  id,
  type: 'transport',
  localCertificateId,
  remoteCertificateId,
})

function connectionWith(entries: StatsEntry[], localSdp = sdpWith('sha-256 0A:0A'), remoteSdp = sdpWith('sha-256 0B:0B')): FingerprintSource {
  return {
    getStats: async () => new Map(entries.map((entry) => [entry.id, entry])),
    localDescription: { sdp: localSdp },
    remoteDescription: { sdp: remoteSdp },
  }
}

describe('connection fingerprints', () => {
  it('come from the certificates the connection used, not from the description text', async () => {
    const connection = connectionWith([transport('T1', 'C1', 'C2'), certificate('C1', 'AA:AA'), certificate('C2', 'BB:BB')])
    expect(await connectionFingerprints(connection)).toEqual({ own: 'sha-256 AA:AA', theirs: 'sha-256 BB:BB' })
  })

  it('read the same whatever letter case the browser reports', async () => {
    const connection = connectionWith([transport('T1', 'C1', 'C2'), certificate('C1', 'aa:aa', 'SHA-256'), certificate('C2', 'bb:bb')])
    expect(await connectionFingerprints(connection)).toEqual({ own: 'sha-256 AA:AA', theirs: 'sha-256 BB:BB' })
  })

  it('are missing when two transports used different certificates', async () => {
    const connection = connectionWith([
      transport('T1', 'C1', 'C2'),
      transport('T2', 'C1', 'C3'),
      certificate('C1', 'AA:AA'),
      certificate('C2', 'BB:BB'),
      certificate('C3', 'EE:EE'),
    ])
    expect(await connectionFingerprints(connection)).toBeNull()
  })

  it('are missing when one transport has not settled on its certificates', async () => {
    const connection = connectionWith([
      transport('T1', 'C1', 'C2'),
      { id: 'T2', type: 'transport' },
      certificate('C1', 'AA:AA'),
      certificate('C2', 'BB:BB'),
    ])
    expect(await connectionFingerprints(connection)).toBeNull()
  })

  it('agree when several transports used the same certificates', async () => {
    const connection = connectionWith([
      transport('T1', 'C1', 'C2'),
      transport('T2', 'C1', 'C2'),
      certificate('C1', 'AA:AA'),
      certificate('C2', 'BB:BB'),
    ])
    expect(await connectionFingerprints(connection)).toEqual({ own: 'sha-256 AA:AA', theirs: 'sha-256 BB:BB' })
  })

  it('are missing while the only transport has not settled on its certificates, whatever the description text says', async () => {
    const connection = connectionWith([{ id: 'T1', type: 'transport' }], sdpWith('sha-256 AA:AA'), sdpWith('sha-256 BB:BB'))
    expect(await connectionFingerprints(connection)).toBeNull()
  })

  it('fall back to the description text when the browser reports no transports', async () => {
    const connection = connectionWith([], sdpWith('sha-256 aa:aa'), sdpWith('SHA-256 BB:BB', 'sha-256 BB:BB'))
    expect(await connectionFingerprints(connection)).toEqual({ own: 'sha-256 AA:AA', theirs: 'sha-256 BB:BB' })
  })

  it('fall back to the description text when the browser cannot report statistics', async () => {
    const connection: FingerprintSource = {
      ...connectionWith([], sdpWith('sha-256 AA:AA'), sdpWith('sha-256 BB:BB')),
      getStats: () => Promise.reject(new Error('NotSupportedError')),
    }
    expect(await connectionFingerprints(connection)).toEqual({ own: 'sha-256 AA:AA', theirs: 'sha-256 BB:BB' })
  })

  it('are missing when the description text names two different fingerprints', async () => {
    const connection = connectionWith([], sdpWith('sha-256 AA:AA'), sdpWith('sha-256 BB:BB', 'sha-256 EE:EE'))
    expect(await connectionFingerprints(connection)).toBeNull()
  })

  it('are missing when a description has no fingerprint', async () => {
    const connection = connectionWith([], sdpWith('sha-256 AA:AA'), sdpWith())
    expect(await connectionFingerprints(connection)).toBeNull()
  })

  it('are missing before there is a description', async () => {
    const connection: FingerprintSource = { ...connectionWith([]), remoteDescription: null }
    expect(await connectionFingerprints(connection)).toBeNull()
  })
})

describe('the certificate a description names', () => {
  it('is the one fingerprint all its lines agree on, whatever their letter case', () => {
    expect(certificateNamedIn(sdpWith('SHA-256 bb:bb', 'sha-256 BB:BB'))).toBe('sha-256 BB:BB')
  })

  it('is unknown when its lines name different fingerprints', () => {
    expect(certificateNamedIn(sdpWith('sha-256 BB:BB', 'sha-256 EE:EE'))).toBeNull()
  })

  it('is unknown when it names none', () => {
    expect(certificateNamedIn(sdpWith())).toBeNull()
  })
})
