type Listener<Args extends unknown[]> = (...args: Args) => void

type ListenersByName<Events extends Record<string, unknown[]>> = { [Name in keyof Events]?: Set<Listener<Events[Name]>> }

export class Emitter<Events extends Record<string, unknown[]>> {
  private readonly listeners: ListenersByName<Events> = {}

  on<Name extends keyof Events>(name: Name, listener: Listener<Events[Name]>): () => void {
    const listeners = this.listeners[name] ?? new Set<Listener<Events[Name]>>()
    listeners.add(listener)
    this.listeners[name] = listeners
    return () => listeners.delete(listener)
  }

  emit<Name extends keyof Events>(name: Name, ...args: Events[Name]): void {
    this.listeners[name]?.forEach((listener) => listener(...args))
  }
}
