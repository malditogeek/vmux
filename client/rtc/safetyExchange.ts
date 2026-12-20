import type { SafetyMessage } from '../../shared/peerMessages.ts'

export type Fingerprints = { own: string; theirs: string }
export type SafetyRole = 'commits' | 'answers'
export type CreateNonce = () => string

export type SafetyExchange =
  | { step: 'notBegun' }
  | { step: 'awaitingCommit' }
  | { step: 'awaitingNonce'; ownNonce: string }
  | { step: 'awaitingReveal'; commitment: string; ownNonce: string }
  | { step: 'agreed'; code: string }
  | { step: 'failed' }

export type SafetyStep = { exchange: SafetyExchange; send: SafetyMessage[] }

type CodeIngredients = { committerFingerprint: string; answererFingerprint: string; committerNonce: string; answererNonce: string }

const COMMITMENT_LABEL = 'vmux safety commitment'
const CODE_LABEL = 'vmux safety code'
const NONCE_BYTES = 32
const DIGITS = 12
const GROUP_SIZE = 4
const BYTES_USED = 6

export const randomNonce: CreateNonce = () => toHex(crypto.getRandomValues(new Uint8Array(NONCE_BYTES)))

export const SAFETY_CHECK_FAILED: SafetyStep = { exchange: { step: 'failed' }, send: [] }

export async function beginSafetyExchange(exchange: SafetyExchange, role: SafetyRole, createNonce: CreateNonce): Promise<SafetyStep> {
  if (exchange.step !== 'notBegun') return SAFETY_CHECK_FAILED
  if (role === 'answers') return { exchange: { step: 'awaitingCommit' }, send: [] }
  const ownNonce = createNonce()
  return { exchange: { step: 'awaitingNonce', ownNonce }, send: [{ type: 'safetyCommit', commitment: await commitmentTo(ownNonce) }] }
}

export async function continueSafetyExchange(
  exchange: SafetyExchange,
  message: SafetyMessage,
  fingerprints: Fingerprints | null,
  createNonce: CreateNonce,
): Promise<SafetyStep> {
  if (exchange.step === 'awaitingCommit' && message.type === 'safetyCommit') return answerCommit(message.commitment, createNonce())
  if (!fingerprints) return SAFETY_CHECK_FAILED
  if (exchange.step === 'awaitingNonce' && message.type === 'safetyNonce') return revealAfter(exchange.ownNonce, message.nonce, fingerprints)
  if (exchange.step === 'awaitingReveal' && message.type === 'safetyReveal') return checkReveal(exchange, message.nonce, fingerprints)
  return SAFETY_CHECK_FAILED
}

function answerCommit(commitment: string, ownNonce: string): SafetyStep {
  return { exchange: { step: 'awaitingReveal', commitment, ownNonce }, send: [{ type: 'safetyNonce', nonce: ownNonce }] }
}

async function revealAfter(ownNonce: string, theirNonce: string, fingerprints: Fingerprints): Promise<SafetyStep> {
  const code = await codeFrom({
    committerFingerprint: fingerprints.own,
    answererFingerprint: fingerprints.theirs,
    committerNonce: ownNonce,
    answererNonce: theirNonce,
  })
  return { exchange: { step: 'agreed', code }, send: [{ type: 'safetyReveal', nonce: ownNonce }] }
}

async function checkReveal(
  awaited: { commitment: string; ownNonce: string },
  revealedNonce: string,
  fingerprints: Fingerprints,
): Promise<SafetyStep> {
  if ((await commitmentTo(revealedNonce)) !== awaited.commitment) return SAFETY_CHECK_FAILED
  const code = await codeFrom({
    committerFingerprint: fingerprints.theirs,
    answererFingerprint: fingerprints.own,
    committerNonce: revealedNonce,
    answererNonce: awaited.ownNonce,
  })
  return { exchange: { step: 'agreed', code }, send: [] }
}

async function commitmentTo(nonce: string): Promise<string> {
  return toHex(await sha256([COMMITMENT_LABEL, nonce]))
}

async function codeFrom(ingredients: CodeIngredients): Promise<string> {
  const { committerFingerprint, answererFingerprint, committerNonce, answererNonce } = ingredients
  return groupDigits(toDigits(await sha256([CODE_LABEL, committerFingerprint, answererFingerprint, committerNonce, answererNonce])))
}

async function sha256(parts: string[]): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(parts))))
}

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function toDigits(digest: Uint8Array): string {
  const number = digest.slice(0, BYTES_USED).reduce((total, byte) => total * 256n + BigInt(byte), 0n)
  return (number % 10n ** BigInt(DIGITS)).toString().padStart(DIGITS, '0')
}

function groupDigits(digits: string): string {
  return digits.match(new RegExp(`\\d{${GROUP_SIZE}}`, 'g'))?.join(' ') ?? digits
}
