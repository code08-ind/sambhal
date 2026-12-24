// What the dashboard keeps in this tab (sessionStorage)
export const SESSION_KEY = 'sambhal-dashboard';
/** A form that was open when the page was left */
export const DRAFT = 'sambhal-draft';

const NAME = 'sambhal-name';
/** The person's name, so that the next page has it at once */
export function keepName(id: string, name: string): void {
  window.sessionStorage.setItem(NAME, JSON.stringify({ id, name }));
}
export function keptName(id: string): string | null {
  const kept = JSON.parse(window.sessionStorage.getItem(NAME) ?? 'null') as {
    id: string;
    name: string;
  } | null;
  return kept?.id === id ? kept.name : null;
}
export const forgetName = () => window.sessionStorage.removeItem(NAME);
