/** The AI's reason without sentences that repeat the title ("Please consider seeing a dermatologist"). */
export function shortReason(reason: string | null | undefined): string {
  const sentences = (reason ?? '').match(/[^.!?]+[.!?]*/g) ?? [];
  const kept = sentences.map(sentence => sentence.trim()).filter(sentence => sentence && !/(doctor|dermatologist)/i.test(sentence));
  return kept.join(' ') || 'Something in your photo is worth a professional look.';
}
