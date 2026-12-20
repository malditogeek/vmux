type DueTask = { dueMs: number; run: () => void }

export class TestClock {
  private nowMs = 0
  private tasks: DueTask[] = []

  readonly now = (): number => this.nowMs

  readonly schedule = (run: () => void, delayMs: number): (() => void) => {
    const task = { dueMs: this.nowMs + delayMs, run }
    this.tasks.push(task)
    return () => {
      this.tasks = this.tasks.filter((waiting) => waiting !== task)
    }
  }

  advance(ms: number): void {
    this.nowMs += ms
    const due = this.tasks.filter((task) => task.dueMs <= this.nowMs)
    this.tasks = this.tasks.filter((task) => !due.includes(task))
    due.forEach((task) => task.run())
  }
}
