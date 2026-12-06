import api from '@forge/api';
import type { ProductClient } from '../adapters/http';
import { AppError } from '../adapters/http';
import { decisionsForIssue, explainDecision, listDecisions, suggestTripwires, type Clients } from './actions';

/** What Rovo passes: the action's inputs plus where the user is (page or issue). */
type Payload = Record<string, unknown> & {
  context?: { confluence?: { contentId?: string }; jira?: { issueKey?: string } };
};

const clients = (): Clients => ({ user: api.asUser() as unknown as ProductClient, app: api.asApp() as unknown as ProductClient });

function wrap(fn: (c: Clients, p: Payload) => Promise<unknown>) {
  return async (payload: Payload) => {
    try {
      return await fn(clients(), payload ?? {});
    } catch (e) {
      console.error('tripwire rovo: error', (e as Error)?.name, (e as Error)?.message);
      return { error: e instanceof AppError ? e.userMessage : 'Tripwire could not read the data right now. Say so; do not guess.' };
    }
  };
}

const str = (v: unknown) => (v === undefined || v === null || v === '' ? undefined : String(v));

export const rovoListDecisions = wrap((c, p) => listDecisions(c, { health: str(p.health) }));
export const rovoExplainDecision = wrap((c, p) =>
  explainDecision(c, { pageId: str(p.pageId), title: str(p.title), contextPageId: str(p.context?.confluence?.contentId) }),
);
export const rovoDecisionsForIssue = wrap((c, p) => decisionsForIssue(c, { issueKey: str(p.issueKey) ?? str(p.context?.jira?.issueKey) }));
export const rovoSuggestTripwires = wrap((c, p) => suggestTripwires(c, { pageId: str(p.pageId), contextPageId: str(p.context?.confluence?.contentId) }));
