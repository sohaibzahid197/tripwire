/** Accepts a page id or a Confluence page link (…/pages/123/… or ?pageId=123). */
export function pageIdFrom(input: string): string {
  const s = input.trim();
  const m = /[?&]pageId=(\d+)/.exec(s) ?? /\/pages\/(\d+)/.exec(s) ?? /^(\d+)$/.exec(s);
  return m ? m[1]! : s;
}
