import type { SafetyCheck } from '../session/person.ts'

export const SAFETY_CHECK_FAILED = 'Safety check failed'
const SAFETY_CODE_NOT_KNOWN_YET = '···· ···· ····'

export function safetyCheckParts(check: SafetyCheck): { named: string; rest: string } {
  if (check.outcome === 'failed') return { named: 'safety check', rest: ' failed' }
  return { named: 'safety code', rest: `: ${check.outcome === 'agreed' ? check.code : SAFETY_CODE_NOT_KNOWN_YET}` }
}
