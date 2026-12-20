import { describe, expect, it } from 'vitest'
import { MessageBudget } from './messageBudget.ts'

describe('message budget', () => {
  it('allows as many messages in a second as it was given', () => {
    const budget = new MessageBudget(3, () => 0)
    expect([budget.spend(), budget.spend(), budget.spend()]).toEqual([true, true, true])
  })

  it('refuses the message that goes over within the same second', () => {
    let nowMs = 5_000
    const budget = new MessageBudget(2, () => nowMs)
    budget.spend()
    budget.spend()
    nowMs += 999
    expect(budget.spend()).toBe(false)
  })

  it('is full again once the second has passed', () => {
    let nowMs = 5_000
    const budget = new MessageBudget(2, () => nowMs)
    budget.spend()
    budget.spend()
    nowMs += 1_000
    expect([budget.spend(), budget.spend(), budget.spend()]).toEqual([true, true, false])
  })
})
