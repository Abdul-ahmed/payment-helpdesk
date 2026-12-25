// Counts tool calls by tool name. Kept in memory, so the counts restart with the server.
export class UsageMeter {
  private counts = new Map<string, number>();

  record(tool: string): void {
    this.counts.set(tool, (this.counts.get(tool) ?? 0) + 1);
  }

  totals(): Record<string, number> {
    return Object.fromEntries(this.counts);
  }
}
