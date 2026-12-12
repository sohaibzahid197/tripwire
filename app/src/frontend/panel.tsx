import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, { Box, Button, Inline, Link, Lozenge, SectionMessage, Spinner, Stack, Text, xcss } from '@forge/react';
import { call } from './api';
import { HEALTH_APPEARANCE, HEALTH_TEXT, STATE_APPEARANCE, STATE_TEXT } from './copy';
import type { Health, TripwireState } from '../domain/types';

type Dependent = { pageId: string; title: string; health: Health; assumptions: Array<{ statement: string; state: TripwireState; label?: string }> };
type Data = { key: string; decisions: Dependent[]; restricted: number };

const itemStyle = xcss({ paddingBlock: 'space.100' });

function summary(d: Data): string {
  const n = d.decisions.length + d.restricted;
  if (n === 0) return 'No decisions depend on this issue yet.';
  return `${n} decision${n === 1 ? '' : 's'} depend${n === 1 ? 's' : ''} on this issue.`;
}

function App() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await call<Data>('issue.decisions'));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (error)
    return (
      <SectionMessage appearance="error" title="Tripwire couldn't load">
        <Text>{error}</Text>
        <Button onClick={load}>Try again</Button>
      </SectionMessage>
    );
  if (!data)
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" label="Loading decisions" />
        <Text>Loading decisions…</Text>
      </Inline>
    );

  return (
    <Stack space="space.100">
      <Text>{summary(data)}</Text>
      {data.decisions.length === 0 && data.restricted === 0 ? (
        <Text size="small">Add this issue as an assumption on a Confluence decision page and Tripwire will warn the owner when it changes.</Text>
      ) : null}
      {data.decisions.map((d) => (
        <Box key={d.pageId} xcss={itemStyle}>
          <Stack space="space.050">
            <Inline space="space.100" alignBlock="center">
              <Lozenge appearance={HEALTH_APPEARANCE[d.health]} isBold>{HEALTH_TEXT[d.health]}</Lozenge>
              <Link href={`/wiki/pages/viewpage.action?pageId=${d.pageId}`} openNewTab>{d.title}</Link>
            </Inline>
            {d.assumptions.map((a, i) => (
              <Inline key={i} space="space.100" alignBlock="center">
                <Lozenge appearance={STATE_APPEARANCE[a.state]}>{STATE_TEXT[a.state]}</Lozenge>
                <Text size="small">
                  {a.statement}
                  {a.label ? ` · ${a.label}` : ''}
                </Text>
              </Inline>
            ))}
          </Stack>
        </Box>
      ))}
      {data.restricted > 0 ? (
        <Text size="small">{data.restricted} restricted decision{data.restricted === 1 ? '' : 's'} (you can't view the page).</Text>
      ) : null}
      <Text size="small">Tripwire checks these assumptions every hour.</Text>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
