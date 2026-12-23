/** Ends a sentence that ends on a name: "Saved Mom's soup." stays one period when the name already ends in one. */
export function endSentence(text: string): string {
  return /[.!?]$/.test(text.trimEnd()) ? text.trimEnd() : `${text}.`;
}
