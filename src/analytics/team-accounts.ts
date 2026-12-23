/** Accounts of the team and its testers, left out of the numbers unless asked for. TEAM_ACCOUNTS replaces this list. */
const DEFAULT_TEAM_ACCOUNTS = 'codeautomation.dev,yopmail.com';

/** Splits "example.com, someone@gmail.com" into whole domains and single addresses. */
export function teamAccounts(value: string | undefined): { domains: string[]; emails: string[] } {
  const entries = (value?.trim() || DEFAULT_TEAM_ACCOUNTS)
    .split(',')
    .map((entry) => entry.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);
  return { domains: entries.filter((entry) => !entry.includes('@')), emails: entries.filter((entry) => entry.includes('@')) };
}
