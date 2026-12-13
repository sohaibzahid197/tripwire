import api from '@forge/api';
import { kvs } from '@forge/kvs';
import { getAppContext } from '@forge/api';
import { revisitStore, targetStore } from './storage';
import { randomUUID } from 'node:crypto';
import { EngineService } from './services/engine';
import type { ProductClient } from './adapters/http';

export { handler } from './resolvers';

type TriggerEvent = { context?: { installContext?: string } };

/**
 * Hourly check. The trigger fires once per installation (Jira and Confluence), so only the
 * Confluence installation runs the engine — otherwise every decision would be checked twice.
 */
/** Which product this installation belongs to, from the app context or the trigger event. */
export function installProduct(event: TriggerEvent): 'confluence' | 'jira' | 'unknown' {
  const parts: string[] = [event?.context?.installContext ?? ''];
  try {
    for (const c of getAppContext().installation?.contexts ?? []) parts.push(String(c));
  } catch {
    /* not available */
  }
  const all = parts.join(' ');
  if (all.includes(':confluence:')) return 'confluence';
  if (all.includes(':jira:')) return 'jira';
  return 'unknown';
}

export const hourly = async (event: TriggerEvent): Promise<{ statusCode: number }> => {
  const product = installProduct(event);
  console.log(`tripwire hourly: install=${product}`);
  // Only the Confluence installation runs the engine. If the product can't be told, run anyway:
  // checking twice is harmless (claims dedupe Revisit items), never checking is not.
  if (product === 'jira') return { statusCode: 204 };
  const engine = new EngineService({ app: api.asApp() as unknown as ProductClient, now: () => new Date(), newId: () => randomUUID().slice(0, 8), revisits: revisitStore, targets: targetStore });
  // Resume where the last run stopped, so a site too big for one run is still fully covered.
  const start = ((await kvs.get('engine.cursor')) as number | undefined) ?? 0;
  const s = await engine.runAll({ start, budgetMs: 540_000 });
  if (s.next === null) await kvs.delete('engine.cursor');
  else await kvs.set('engine.cursor', s.next);
  console.log(`tripwire hourly: start=${start} checked=${s.checked} tripped=${s.tripped} revisits=${s.revisits} errors=${s.errors} more=${s.next !== null}`);
  return { statusCode: 200 };
};

export { rovoListDecisions, rovoExplainDecision, rovoDecisionsForIssue, rovoSuggestTripwires } from './rovo';
