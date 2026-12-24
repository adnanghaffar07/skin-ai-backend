/** A scan's short tag, from its id: names its plan and its kept AI reading. */
export function scanTag(id: string): string {
  return id.replace(/[^0-9a-z]/gi, '').slice(-8);
}
