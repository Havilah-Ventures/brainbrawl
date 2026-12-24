/** The length at which a question steps down a size, so all four answers stay in view (ADR-0043). */
export function questionLength(text: string): 'short' | 'long' | 'longest' {
  if (text.length > 100) return 'longest';
  return text.length > 60 ? 'long' : 'short';
}
