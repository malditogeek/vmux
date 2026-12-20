import { describe, expect, it } from 'vitest'
import type { SafetyMessage } from '../../shared/peerMessages.ts'
import { beginSafetyExchange, continueSafetyExchange, type Fingerprints, type SafetyExchange, type SafetyStep } from './safetyExchange.ts'

const nonceOf = (pair: string) => pair.repeat(32)
const ANA_NONCE = nonceOf('a1')
const BOB_NONCE = nonceOf('b2')
const ANA_CERTIFICATE = 'sha-256 AA:AA'
const BOB_CERTIFICATE = 'sha-256 BB:BB'
const MIDDLEMAN_TO_ANA = 'sha-256 E1:E1'
const MIDDLEMAN_TO_BOB = 'sha-256 E2:E2'

type Side = { exchange: SafetyExchange; fingerprints: Fingerprints | null; nonce: string }

const side = (own: string, theirs: string, nonce: string): Side => ({ exchange: { step: 'notBegun' }, fingerprints: { own, theirs }, nonce })

async function begin(who: Side, role: 'commits' | 'answers'): Promise<SafetyMessage[]> {
  return settle(who, await beginSafetyExchange(who.exchange, role, () => who.nonce))
}

async function hand(who: Side, message: SafetyMessage | undefined): Promise<SafetyMessage[]> {
  if (!message) throw new Error('nothing was sent')
  return settle(who, await continueSafetyExchange(who.exchange, message, who.fingerprints, () => who.nonce))
}

function settle(who: Side, step: SafetyStep): SafetyMessage[] {
  who.exchange = step.exchange
  return step.send
}

async function honestCall(anaSide: Side, bobSide: Side): Promise<void> {
  const [commit] = await begin(anaSide, 'commits')
  await begin(bobSide, 'answers')
  const [nonce] = await hand(bobSide, commit)
  const [reveal] = await hand(anaSide, nonce)
  await hand(bobSide, reveal)
}

async function codeOfHonestCall(anaSide: Side, bobSide: Side): Promise<string> {
  await honestCall(anaSide, bobSide)
  if (anaSide.exchange.step !== 'agreed') throw new Error(`Ana ended at ${anaSide.exchange.step}`)
  return anaSide.exchange.code
}

const anaTalkingToBob = (nonce = ANA_NONCE) => side(ANA_CERTIFICATE, BOB_CERTIFICATE, nonce)
const bobTalkingToAna = (nonce = BOB_NONCE) => side(BOB_CERTIFICATE, ANA_CERTIFICATE, nonce)

describe('safety exchange', () => {
  it('gives both people the same twelve digits in three groups', async () => {
    const anaSide = anaTalkingToBob()
    const bobSide = bobTalkingToAna()
    await honestCall(anaSide, bobSide)
    expect(anaSide.exchange).toEqual({ step: 'agreed', code: expect.stringMatching(/^\d{4} \d{4} \d{4}$/) })
    expect(bobSide.exchange).toEqual(anaSide.exchange)
  })

  it('commits before it shows its random value', async () => {
    const [commit] = await begin(anaTalkingToBob(), 'commits')
    expect(commit?.type).toBe('safetyCommit')
    expect(JSON.stringify(commit)).not.toContain(ANA_NONCE)
  })

  it('says nothing first on the side that answers', async () => {
    expect(await begin(bobTalkingToAna(), 'answers')).toEqual([])
  })

  it('is stable for known certificates and random values', async () => {
    expect(await codeOfHonestCall(anaTalkingToBob(), bobTalkingToAna())).toBe(KNOWN_CODE)
  })

  it.each([
    ['the first random value', () => [anaTalkingToBob(nonceOf('c3')), bobTalkingToAna()] as const],
    ['the second random value', () => [anaTalkingToBob(), bobTalkingToAna(nonceOf('c3'))] as const],
    ['the first certificate', () => [side('sha-256 CC:CC', BOB_CERTIFICATE, ANA_NONCE), side(BOB_CERTIFICATE, 'sha-256 CC:CC', BOB_NONCE)] as const],
    ['the second certificate', () => [side(ANA_CERTIFICATE, 'sha-256 CC:CC', ANA_NONCE), side('sha-256 CC:CC', ANA_CERTIFICATE, BOB_NONCE)] as const],
  ])('changes with %s', async (_what, sides) => {
    expect(await codeOfHonestCall(...sides())).not.toBe(KNOWN_CODE)
  })

  it('depends on who committed', async () => {
    expect(await codeOfHonestCall(bobTalkingToAna(), anaTalkingToBob())).not.toBe(KNOWN_CODE)
  })

  it('fails when the revealed value is not the committed one', async () => {
    const anaSide = anaTalkingToBob()
    const bobSide = bobTalkingToAna()
    const [commit] = await begin(anaSide, 'commits')
    await begin(bobSide, 'answers')
    await hand(bobSide, commit)
    expect(await hand(bobSide, { type: 'safetyReveal', nonce: nonceOf('c3') })).toEqual([])
    expect(bobSide.exchange).toEqual({ step: 'failed' })
  })

  it('fails when a reveal arrives before a commit', async () => {
    const bobSide = bobTalkingToAna()
    await begin(bobSide, 'answers')
    await hand(bobSide, { type: 'safetyReveal', nonce: ANA_NONCE })
    expect(bobSide.exchange).toEqual({ step: 'failed' })
  })

  it('fails when a second commit arrives', async () => {
    const anaSide = anaTalkingToBob()
    const bobSide = bobTalkingToAna()
    const [commit] = await begin(anaSide, 'commits')
    await begin(bobSide, 'answers')
    await hand(bobSide, commit)
    expect(await hand(bobSide, commit)).toEqual([])
    expect(bobSide.exchange).toEqual({ step: 'failed' })
  })

  it('fails when a commit arrives at the side that commits', async () => {
    const anaSide = anaTalkingToBob()
    const [commit] = await begin(anaSide, 'commits')
    expect(await hand(anaSide, commit)).toEqual([])
    expect(anaSide.exchange).toEqual({ step: 'failed' })
  })

  it('fails when a random value arrives at the side that answers', async () => {
    const bobSide = bobTalkingToAna()
    await begin(bobSide, 'answers')
    await hand(bobSide, { type: 'safetyNonce', nonce: ANA_NONCE })
    expect(bobSide.exchange).toEqual({ step: 'failed' })
  })

  it.each([
    ['commit', { type: 'safetyCommit', commitment: ANA_NONCE }],
    ['random value', { type: 'safetyNonce', nonce: BOB_NONCE }],
    ['reveal', { type: 'safetyReveal', nonce: ANA_NONCE }],
  ] as const)('fails when a %s arrives after both agreed', async (_what, repeated) => {
    const anaSide = anaTalkingToBob()
    const bobSide = bobTalkingToAna()
    await honestCall(anaSide, bobSide)
    await hand(anaSide, repeated)
    await hand(bobSide, repeated)
    expect([anaSide.exchange, bobSide.exchange]).toEqual([{ step: 'failed' }, { step: 'failed' }])
  })

  it('stays failed whatever arrives next', async () => {
    const bobSide = bobTalkingToAna()
    await begin(bobSide, 'answers')
    await hand(bobSide, { type: 'safetyReveal', nonce: ANA_NONCE })
    expect(await hand(bobSide, { type: 'safetyCommit', commitment: ANA_NONCE })).toEqual([])
    expect(bobSide.exchange).toEqual({ step: 'failed' })
  })

  it.each(['commits', 'answers'] as const)('does not begin on the side that %s once the check has failed', async (role) => {
    const anaSide = anaTalkingToBob()
    anaSide.exchange = { step: 'failed' }
    expect(await begin(anaSide, role)).toEqual([])
    expect(anaSide.exchange).toEqual({ step: 'failed' })
  })

  it('fails when the certificates cannot be read', async () => {
    const anaSide: Side = { ...anaTalkingToBob(), fingerprints: null }
    const bobSide = bobTalkingToAna()
    const [commit] = await begin(anaSide, 'commits')
    await begin(bobSide, 'answers')
    const [nonce] = await hand(bobSide, commit)
    expect(await hand(anaSide, nonce)).toEqual([])
    expect(anaSide.exchange).toEqual({ step: 'failed' })
  })

  it('gives two different codes when a middleman relays the honest values between its own two certificates', async () => {
    const anaSide = side(ANA_CERTIFICATE, MIDDLEMAN_TO_ANA, ANA_NONCE)
    const bobSide = side(BOB_CERTIFICATE, MIDDLEMAN_TO_BOB, BOB_NONCE)
    await honestCall(anaSide, bobSide)
    expect(anaSide.exchange.step).toBe('agreed')
    expect(bobSide.exchange.step).toBe('agreed')
    expect(anaSide.exchange).not.toEqual(bobSide.exchange)
  })

  it('gives two different codes when a middleman runs both exchanges itself and answers Ana with the value it learned from Bob', async () => {
    const anaSide = side(ANA_CERTIFICATE, MIDDLEMAN_TO_ANA, ANA_NONCE)
    const bobSide = side(BOB_CERTIFICATE, MIDDLEMAN_TO_BOB, BOB_NONCE)
    const towardsBob = side(MIDDLEMAN_TO_BOB, BOB_CERTIFICATE, nonceOf('e3'))
    const towardsAna = side(MIDDLEMAN_TO_ANA, ANA_CERTIFICATE, BOB_NONCE)
    const [commitToBob] = await begin(towardsBob, 'commits')
    await begin(bobSide, 'answers')
    const [learnedFromBob] = await hand(bobSide, commitToBob)
    const [commitFromAna] = await begin(anaSide, 'commits')
    await begin(towardsAna, 'answers')
    const [copiedToAna] = await hand(towardsAna, commitFromAna)
    await hand(anaSide, copiedToAna)
    const [revealToBob] = await hand(towardsBob, learnedFromBob)
    await hand(bobSide, revealToBob)
    expect(copiedToAna).toEqual(learnedFromBob)
    expect(anaSide.exchange.step).toBe('agreed')
    expect(bobSide.exchange.step).toBe('agreed')
    expect(anaSide.exchange).not.toEqual(bobSide.exchange)
  })
})

const KNOWN_CODE = '8490 4232 6858'
