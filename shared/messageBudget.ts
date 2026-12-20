const SECOND_MS = 1000

export class MessageBudget {
  private readonly perSecond: number
  private readonly now: () => number
  private secondStartedMs: number
  private spent = 0

  constructor(perSecond: number, now: () => number) {
    this.perSecond = perSecond
    this.now = now
    this.secondStartedMs = now()
  }

  spend(): boolean {
    this.refillWhenTheSecondHasPassed()
    this.spent += 1
    return this.spent <= this.perSecond
  }

  private refillWhenTheSecondHasPassed(): void {
    const nowMs = this.now()
    if (nowMs - this.secondStartedMs < SECOND_MS) return
    this.secondStartedMs = nowMs
    this.spent = 0
  }
}
