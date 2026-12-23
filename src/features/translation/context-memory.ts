/**
 * Rolling record of what was said and how it was translated, so a fresh session after a reconnect
 * keeps the understanding the previous one had built.
 */
export class ContextMemory {
  private source: string[] = [];
  private translations: string[] = [];

  constructor(private readonly maxLines = 10) {}

  addSource(line: string): void {
    this.push(this.source, line);
  }

  addTranslation(line: string): void {
    this.push(this.translations, line);
  }

  snapshot(): { source: readonly string[]; translations: readonly string[] } {
    return { source: [...this.source], translations: [...this.translations] };
  }

  private push(list: string[], line: string): void {
    const trimmed = line.trim();
    if (!trimmed) return;
    list.push(trimmed);
    if (list.length > this.maxLines) list.shift();
  }
}
