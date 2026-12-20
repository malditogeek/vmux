import { isRecord, type JsonRecord } from '../../shared/untrustedJson.ts'
import type { Fingerprints } from './safetyExchange.ts'

export type FingerprintSource = {
  getStats(): Promise<{ forEach(visit: (entry: unknown) => void): void }>
  localDescription: { sdp?: string } | null
  remoteDescription: { sdp?: string } | null
}

type CertificateReading = Fingerprints | 'unsettled' | 'notReported'

const FINGERPRINT_LINES = /^a=fingerprint:(\S+)\s+(\S+)\s*$/gm

export async function connectionFingerprints(connection: FingerprintSource): Promise<Fingerprints | null> {
  const reading = await fingerprintsOfCertificatesInUse(connection)
  if (reading === 'notReported') return fingerprintsInDescriptions(connection)
  return reading === 'unsettled' ? null : reading
}

export function certificateNamedIn(sdp: string): string | null {
  return theOnlyOne(fingerprintsIn(sdp))
}

async function fingerprintsOfCertificatesInUse(connection: FingerprintSource): Promise<CertificateReading> {
  const entries = await statisticsOf(connection)
  const transports = entries.filter((entry) => entry.type === 'transport')
  const pairs = transports.map((transport) => certificatePairOf(transport, entries))
  const settled = pairs.filter((pair) => pair !== null)
  if (transports.length === 0) return 'notReported'
  if (settled.length < pairs.length) return 'unsettled'
  return theOnlyOne(settled.map((pair) => JSON.stringify(pair))) ? (settled[0] ?? 'unsettled') : 'unsettled'
}

async function statisticsOf(connection: FingerprintSource): Promise<JsonRecord[]> {
  const entries: JsonRecord[] = []
  try {
    const report = await connection.getStats()
    report.forEach((entry) => {
      if (isRecord(entry)) entries.push(entry)
    })
  } catch {
    return []
  }
  return entries
}

function certificatePairOf(transport: JsonRecord, entries: JsonRecord[]): Fingerprints | null {
  const own = certificateFingerprint(transport.localCertificateId, entries)
  const theirs = certificateFingerprint(transport.remoteCertificateId, entries)
  return own && theirs ? { own, theirs } : null
}

function certificateFingerprint(certificateId: unknown, entries: JsonRecord[]): string | null {
  const certificate = entries.find((entry) => entry.type === 'certificate' && entry.id === certificateId)
  if (typeof certificate?.fingerprintAlgorithm !== 'string' || typeof certificate.fingerprint !== 'string') return null
  return sameSpelling(certificate.fingerprintAlgorithm, certificate.fingerprint)
}

function fingerprintsInDescriptions(connection: FingerprintSource): Fingerprints | null {
  const own = certificateNamedIn(connection.localDescription?.sdp ?? '')
  const theirs = certificateNamedIn(connection.remoteDescription?.sdp ?? '')
  return own && theirs ? { own, theirs } : null
}

function fingerprintsIn(sdp: string): string[] {
  return [...sdp.matchAll(FINGERPRINT_LINES)].map(([, algorithm = '', value = '']) => sameSpelling(algorithm, value))
}

function sameSpelling(algorithm: string, value: string): string {
  return `${algorithm.toLowerCase()} ${value.toUpperCase()}`
}

function theOnlyOne(values: string[]): string | null {
  const [first] = values
  return first !== undefined && values.every((value) => value === first) ? first : null
}
