import React, { useCallback, useEffect, useMemo, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  ButtonGroup,
  DynamicTable,
  Heading,
  Inline,
  Link,
  Lozenge,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTransition,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Text,
  User,
  xcss,
} from '@forge/react';
import { call } from './api';
import { formatDateTime, HEALTH_APPEARANCE, HEALTH_TEXT } from './copy';
import type { Health } from '../domain/types';

type Row = { pageId: string; title: string; spaceKey?: string; health: Health; ownerId: string; tripped: number; total: number; unknown: number; lastCheckedAt?: string };
type DemoState = { projectKey: string; projectCreated: boolean; issues: Record<string, string>; pages: Record<string, string>; checked: boolean; revisitKey?: string; spaceId?: string };
type DemoStatus = { isAdmin: boolean; state: DemoState | null; spaces: Array<{ id: string; key: string; name: string }> };
type Filter = 'all' | Health | 'cant_check';
type Opt = { label: string; value: string };

const STEPS: Array<{ step: string; text: string }> = [
  { step: 'project', text: 'Creating the demo Jira project…' },
  { step: 'issues', text: 'Creating 12 demo issues…' },
  { step: 'pages', text: 'Creating 3 decision pages with assumptions…' },
  { step: 'check', text: 'Checking the decisions…' },
];

const pad = xcss({ padding: 'space.300' });

function matches(r: Row, f: Filter) {
  if (f === 'all') return r.health !== 'superseded';
  if (f === 'cant_check') return r.unknown > 0 && r.health !== 'superseded';
  return r.health === f;
}

function DemoBox({ status, reload, settle }: { status: DemoStatus; reload: () => void; settle: () => Promise<void> }) {
  const [space, setSpace] = useState<Opt | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'load' | 'remove' | null>(null);
  const s = status.state;
  const done = !!s?.checked;

  const load = async () => {
    setConfirm(null);
    setError(null);
    try {
      for (const st of STEPS) {
        setBusy(st.text);
        const args = { step: st.step, spaceId: space?.value ?? s?.spaceId };
        // Each step is safe to run again, so retry once before showing an error (slow sites can time out).
        await call('demo.run', args).catch(() => call('demo.run', args));
      }
    } catch (e) {
      setError(`${(e as Error).message} You can run "Load demo data" again to continue.`);
      setBusy(null);
      reload();
      return;
    }
    // New pages take a few seconds to reach Confluence search; keep refreshing until they show.
    setBusy('Adding the decisions to the register…');
    await settle();
    setBusy(null);
  };
  const remove = async () => {
    setConfirm(null);
    setError(null);
    setBusy('Removing demo data…');
    try {
      await call('demo.remove');
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(null);
    reload();
  };

  return (
    <Stack space="space.100">
      <Heading as="h3">Demo data</Heading>
      {done ? (
        <Text>
          Demo data is loaded: Jira project {s!.projectKey}, {Object.keys(s!.issues).length} issues and {Object.keys(s!.pages).length} decision pages
          {s!.revisitKey ? `. Revisit item: ${s!.revisitKey}` : ''}.
        </Text>
      ) : (
        <Stack space="space.100">
          <Text>
            Creates a fictional example (Northwind Labs): a Jira project TRIPDEMO with 12 issues, and 3 decision pages in the space you choose. One decision is At risk with a
            Revisit item, one is Healthy and one Needs review. Takes about a minute. You can remove it all later.
          </Text>
          {status.spaces.length === 0 ? (
            <SectionMessage appearance="warning">
              <Text>No Confluence space found that you can add pages to. Create a space first, then reload this page.</Text>
            </SectionMessage>
          ) : null}
          <Box xcss={xcss({ maxWidth: '320px' })}>
            <Select
              inputId="demo-space"
              placeholder="Choose a Confluence space"
              options={status.spaces.map((x) => ({ label: `${x.name} (${x.key})`, value: x.id }))}
              onChange={(o: Opt) => setSpace(o)}
            />
          </Box>
        </Stack>
      )}
      {busy ? (
        <Inline space="space.100" alignBlock="center">
          <Spinner size="small" label="Working" />
          <Text>{busy}</Text>
        </Inline>
      ) : null}
      {error ? (
        <SectionMessage appearance="error">
          <Text>{error}</Text>
        </SectionMessage>
      ) : null}
      <ButtonGroup>
        {!done ? (
          <Button appearance="primary" isDisabled={!!busy || (!space && !s?.spaceId)} onClick={() => setConfirm('load')}>
            Load demo data
          </Button>
        ) : null}
        {s ? (
          <Button appearance="subtle" isDisabled={!!busy} onClick={() => setConfirm('remove')}>
            Remove demo data
          </Button>
        ) : null}
      </ButtonGroup>
      <ModalTransition>
        {confirm ? (
          <Modal onClose={() => setConfirm(null)}>
            <ModalHeader>
              <ModalTitle>{confirm === 'load' ? 'Load demo data?' : 'Remove demo data?'}</ModalTitle>
            </ModalHeader>
            <ModalBody>
              <Text>
                {confirm === 'load'
                  ? 'Tripwire will create a demo Jira project (key TRIPDEMO, or TRIPDEMO2… if that key is taken) with 12 issues and 3 Confluence pages. Nothing existing is changed.'
                  : `The 3 demo pages and Jira project ${s?.projectKey ?? 'TRIPDEMO'} will be moved to the trash. Admins can restore them from there.`}
              </Text>
            </ModalBody>
            <ModalFooter>
              <Button appearance="subtle" onClick={() => setConfirm(null)}>
                Cancel
              </Button>
              <Button appearance={confirm === 'load' ? 'primary' : 'danger'} onClick={confirm === 'load' ? load : remove}>
                {confirm === 'load' ? 'Load' : 'Remove'}
              </Button>
            </ModalFooter>
          </Modal>
        ) : null}
      </ModalTransition>
    </Stack>
  );
}

function App() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [me, setMe] = useState<string | null>(null);
  const [demo, setDemo] = useState<DemoStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [owner, setOwner] = useState<string | null>(null);
  const [space, setSpace] = useState<string | null>(null);

  const load = useCallback(async (): Promise<number> => {
    setError(null);
    try {
      const [r, d] = await Promise.all([call<{ rows: Row[]; truncated: boolean; me: string }>('register.list'), call<DemoStatus>('demo.status')]);
      setRows(r.rows);
      setTruncated(r.truncated);
      setMe(r.me);
      setDemo(d);
      return r.rows.length;
    } catch (e) {
      setError((e as Error).message);
      return -1;
    }
  }, []);
  const settle = useCallback(async () => {
    const target = (rows?.length ?? 0) + 3;
    for (let i = 0; i < 8; i++) {
      const n = await load();
      if (n < 0 || n >= target) return;
      await new Promise((ok) => setTimeout(ok, 3000));
    }
  }, [load, rows]);
  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(
    () => (rows ?? []).filter((r) => matches(r, filter) && (!owner || r.ownerId === owner) && (!space || r.spaceKey === space)),
    [rows, filter, owner, space],
  );

  if (error)
    return (
      <Box xcss={pad}>
        <SectionMessage appearance="error" title="Tripwire couldn't load the register">
          <Text>{error}</Text>
          <Button onClick={load}>Try again</Button>
        </SectionMessage>
      </Box>
    );
  if (!rows)
    return (
      <Box xcss={pad}>
        <Inline space="space.100" alignBlock="center">
          <Spinner size="small" label="Loading decisions" />
          <Text>Loading decisions…</Text>
        </Inline>
      </Box>
    );

  const count = (f: Filter) => rows.filter((r) => matches(r, f)).length;
  const tabs: Array<[Filter, string]> = [
    ['all', 'All'],
    ['at_risk', 'At risk'],
    ['needs_review', 'Needs review'],
    ['healthy', 'Healthy'],
    ['cant_check', "Can't check"],
    ['superseded', 'Superseded'],
  ];
  const spaces = [...new Set(rows.map((r) => r.spaceKey).filter(Boolean) as string[])];

  return (
    <Box xcss={pad}>
      <Stack space="space.200">
        <Heading as="h1">Tripwire decisions</Heading>
        <Text>Every decision being watched, with the assumptions that no longer hold first. Tripwire checks them every hour.</Text>
        {rows.length === 0 ? (
          <SectionMessage title="No decisions are being watched yet">
            <Text>Add the Tripwire decision macro to any Confluence page where a decision is recorded, then add the assumptions it depends on. Site admins can also use Load demo data below.</Text>
            <Button appearance="subtle" onClick={load}>
              Refresh
            </Button>
          </SectionMessage>
        ) : (
          <Stack space="space.150">
            <ButtonGroup>
              {tabs.map(([f, label]) => (
                <Button key={f} appearance={filter === f ? 'primary' : 'subtle'} onClick={() => setFilter(f)}>
                  {`${label} (${count(f)})`}
                </Button>
              ))}
            </ButtonGroup>
            <Inline space="space.100">
              <Button appearance={owner ? 'primary' : 'default'} onClick={() => setOwner(owner ? null : me)}>
                Owned by me
              </Button>
              <Box xcss={xcss({ width: '200px' })}>
                <Select inputId="space" isClearable placeholder="Any space" options={spaces.map((s) => ({ label: s, value: s }))} onChange={(o: Opt | null) => setSpace(o?.value ?? null)} />
              </Box>
              <Button appearance="subtle" onClick={load}>
                Refresh
              </Button>
            </Inline>
            <DynamicTable
              caption={`${visible.length} decision${visible.length === 1 ? '' : 's'}`}
              rowsPerPage={25}
              emptyView={<Text>No decisions match these filters.</Text>}
              head={{
                cells: [
                  { key: 'health', content: 'Health' },
                  { key: 'title', content: 'Decision' },
                  { key: 'owner', content: 'Owner' },
                  { key: 'space', content: 'Space' },
                  { key: 'assumptions', content: 'Assumptions' },
                  { key: 'checked', content: 'Last checked' },
                ],
              }}
              rows={visible.map((r) => ({
                key: r.pageId,
                cells: [
                  { key: 'health', content: <Lozenge appearance={HEALTH_APPEARANCE[r.health]} isBold>{HEALTH_TEXT[r.health]}</Lozenge> },
                  { key: 'title', content: <Link href={`/wiki/pages/viewpage.action?pageId=${r.pageId}`}>{r.title}</Link> },
                  { key: 'owner', content: <User accountId={r.ownerId} /> },
                  { key: 'space', content: r.spaceKey ?? '' },
                  { key: 'assumptions', content: r.total === 0 ? 'None yet' : `${r.tripped}/${r.total} no longer hold${r.unknown ? ` · ${r.unknown} can't check` : ''}` },
                  { key: 'checked', content: formatDateTime(r.lastCheckedAt) },
                ],
              }))}
            />
            {truncated ? <Text size="small">Showing the first 200 decisions.</Text> : null}
          </Stack>
        )}
        {demo?.isAdmin ? <DemoBox status={demo} reload={load} settle={settle} /> : null}
      </Stack>
    </Box>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
