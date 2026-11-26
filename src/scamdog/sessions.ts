/**
 * Simulated sign-in. In a real bank, the bank's login system proves who is
 * holding the phone. Here, signing in gives back a secret token, and Scamdog
 * only trusts that token, not a user id typed in by the caller.
 */
export class SessionRegistry {
  private sessions = new Map<string, string>(); // token -> userId
  private counter = 0;

  signIn(userId: string): string {
    this.counter += 1;
    const random = Math.random().toString(36).slice(2, 10);
    const token = `session-${this.counter}-${random}`;
    this.sessions.set(token, userId);
    return token;
  }

  signOut(token: string): void {
    this.sessions.delete(token);
  }

  /** Who does this token belong to? Null if it's fake or signed out. */
  whoIs(token: string): string | null {
    return this.sessions.get(token) ?? null;
  }
}
