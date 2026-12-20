export type AdmissionLimits = { connections: number; connectionsPerAddress: number }

export type AdmissionOutcome = 'admitted' | 'addressFull' | 'serverFull'

export class Admission {
  private readonly limits: AdmissionLimits
  private readonly connectionsByAddress = new Map<string, number>()
  private connections = 0

  constructor(limits: AdmissionLimits) {
    this.limits = limits
  }

  admit(address: string): AdmissionOutcome {
    const fromAddress = this.connectionsByAddress.get(address) ?? 0
    if (fromAddress >= this.limits.connectionsPerAddress) return 'addressFull'
    if (this.connections >= this.limits.connections) return 'serverFull'
    this.connectionsByAddress.set(address, fromAddress + 1)
    this.connections += 1
    return 'admitted'
  }

  release(address: string): void {
    const fromAddress = this.connectionsByAddress.get(address)
    if (fromAddress === undefined) return
    this.connections -= 1
    if (fromAddress === 1) this.connectionsByAddress.delete(address)
    else this.connectionsByAddress.set(address, fromAddress - 1)
  }
}
