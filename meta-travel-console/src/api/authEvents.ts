type Listener = () => void;

class AuthEvents {
  private readonly listeners = new Set<Listener>();

  subscribe({ listener }: { listener: Listener }): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emitUnauthorized(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export const authEvents = new AuthEvents();
