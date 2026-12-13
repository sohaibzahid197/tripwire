import React, { useCallback, useEffect, useRef, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  ButtonGroup,
  DatePicker,
  Heading,
  Inline,
  Label,
  Link,
  Lozenge,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTransition,
  ErrorMessage,
  RadioGroup,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Text,
  TextArea,
  Textfield,
  User,
  UserPicker,
  xcss,
} from '@forge/react';
import { call } from './api';
import { pageIdFrom } from './pageId';
import { COPY, HEALTH_APPEARANCE, HEALTH_TEXT, KIND_TEXT, STATE_APPEARANCE, STATE_TEXT, formatDateTime } from './copy';
import type { Comparator, Decision, Tripwire, TripwireKind, TripwireSpec } from '../domain/types';
import type { Evaluation } from '../domain/evaluate';
import { formatDate } from '../domain/evaluate';

type Loaded = { decision: Decision | null; canEdit: boolean; me: string };

const cardStyle = xcss({ borderColor: 'color.border', borderStyle: 'solid', borderWidth: 'border.width', borderRadius: 'border.radius', padding: 'space.200' });
const rowStyle = xcss({ paddingBlock: 'space.100' });

/** Today in the viewer's own time zone (toISOString would give the UTC date). */
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ---------- Decision details form ----------
function DetailsModal(props: { initial?: Decision; me: string; onClose: () => void; onSaved: (d: Decision) => void }) {
  const [title, setTitle] = useState(props.initial?.title ?? '');
  const [ownerId, setOwnerId] = useState(props.initial?.ownerId ?? props.me);
  const [decidedOn, setDecidedOn] = useState(props.initial?.decidedOn ?? today());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!title.trim()) return setError('Give the decision a title');
    if (!ownerId) return setError('Choose an owner');
    setBusy(true);
    setError(null);
    try {
      const d = await call<Decision>(props.initial ? 'decision.update' : 'decision.create', { title, ownerId, decidedOn });
      props.onSaved(d);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Modal onClose={props.onClose}>
      <ModalHeader>
        <ModalTitle>{props.initial ? 'Edit decision' : 'Record a decision'}</ModalTitle>
      </ModalHeader>
      <ModalBody>
        <Stack space="space.150">
          <Box>
            <Label labelFor="tw-title">Decision</Label>
            <Textfield id="tw-title" defaultValue={title} placeholder="e.g. Launch Atlas in Q2" onChange={(e) => setTitle(e.target.value)} />
          </Box>
          <UserPicker label="Owner" name="owner" defaultValue={ownerId} onChange={(u) => setOwnerId(u && 'id' in u ? String(u.id) : '')} />
          <Box>
            <Label labelFor="tw-date">Decided on</Label>
            <DatePicker id="tw-date" value={decidedOn} onChange={(v) => setDecidedOn(v)} />
          </Box>
          {error ? <ErrorMessage>{error}</ErrorMessage> : null}
        </Stack>
      </ModalBody>
      <ModalFooter>
        <Button appearance="subtle" onClick={props.onClose}>Cancel</Button>
        <Button appearance="primary" isDisabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save decision'}</Button>
      </ModalFooter>
    </Modal>
  );
}

// ---------- Add assumption ----------
const OPS: Array<{ label: string; value: Comparator }> = [
  { label: 'more than', value: 'gt' },
  { label: 'at least', value: 'gte' },
  { label: 'fewer than', value: 'lt' },
  { label: 'at most', value: 'lte' },
];

function buildSpec(kind: TripwireKind, f: Record<string, string>): TripwireSpec {
  switch (kind) {
    case 'issue_date':
      return { kind, params: { issueKey: (f.issueKey ?? '').trim().toUpperCase(), field: 'duedate', limit: f.limit ?? '' } };
    case 'issue_status':
      return {
        kind,
        params: {
          issueKey: (f.issueKey ?? '').trim().toUpperCase(),
          badStatuses: (f.badStatuses ?? '').split(',').map((s) => s.trim()).filter(Boolean),
        },
      };
    case 'jql_count':
      return { kind, params: { jql: (f.jql ?? '').trim(), operator: (f.operator as Comparator) || 'gte', threshold: (f.threshold ?? '').trim() === '' ? NaN : Number(f.threshold) } };
    case 'review_date':
      return { kind, params: { date: f.date ?? '' } };
    case 'page_changed':
      return { kind, params: { pageId: pageIdFrom(f.page ?? ''), since: f.since ?? '' } };
  }
}

function AddTripwireModal(props: { onClose: () => void; onSaved: (d: Decision) => void }) {
  const [statement, setStatement] = useState('');
  const [kind, setKind] = useState<TripwireKind>('issue_date');
  const [f, setF] = useState<Record<string, string>>({ operator: 'gte', badStatuses: "Won't Do, Cancelled" });
  const [preview, setPreview] = useState<Evaluation | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (k: string, v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setPreview(null);
  };

  const runPreview = async () => {
    setPreviewing(true);
    setError(null);
    try {
      setPreview(await call<Evaluation>('tripwire.preview', { spec: buildSpec(kind, f) }));
    } catch (e) {
      setPreview(null);
      setError((e as Error).message);
    } finally {
      setPreviewing(false);
    }
  };

  const save = async () => {
    if (!statement.trim()) return setError('Say what must stay true');
    setBusy(true);
    setError(null);
    try {
      props.onSaved(await call<Decision>('tripwire.add', { statement, spec: buildSpec(kind, f) }));
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Modal onClose={props.onClose} width="medium">
      <ModalHeader>
        <ModalTitle>Add an assumption</ModalTitle>
      </ModalHeader>
      <ModalBody>
        <Stack space="space.200">
          <Box>
            <Label labelFor="tw-stmt">What must stay true?</Label>
            <TextArea id="tw-stmt" defaultValue={statement} placeholder='e.g. "Payments epic ships by 1 Feb"' onChange={(e) => setStatement(e.target.value)} />
          </Box>
          <Box>
            <Text weight="semibold">How should Tripwire check it?</Text>
            <RadioGroup
              name="tw-kind"
              value={kind}
              options={(Object.keys(KIND_TEXT) as TripwireKind[]).map((k) => ({ name: 'kind', value: k, label: KIND_TEXT[k] }))}
              onChange={(e) => {
                setKind(e.target.value as TripwireKind);
                setPreview(null);
              }}
            />
          </Box>

          {kind === 'issue_date' || kind === 'issue_status' ? (
            <Box>
              <Label labelFor="tw-key">Jira issue key</Label>
              <Textfield id="tw-key" defaultValue={f.issueKey ?? ''} placeholder="ABC-123" onChange={(e) => set('issueKey', e.target.value)} />
            </Box>
          ) : null}
          {kind === 'issue_date' ? (
            <Box>
              <Label labelFor="tw-limit">Breaks if the due date moves later than</Label>
              <DatePicker id="tw-limit" placeholder="Choose a date" value={f.limit} onChange={(v) => set('limit', v)} />
            </Box>
          ) : null}
          {kind === 'issue_status' ? (
            <Box>
              <Label labelFor="tw-bad">Breaks if the status or resolution becomes (comma-separated)</Label>
              <Textfield id="tw-bad" defaultValue={f.badStatuses ?? ''} onChange={(e) => set('badStatuses', e.target.value)} />
            </Box>
          ) : null}
          {kind === 'jql_count' ? (
            <Stack space="space.100">
              <Box>
                <Label labelFor="tw-jql">JQL</Label>
                <TextArea id="tw-jql" defaultValue={f.jql ?? ''} placeholder='project = MSD AND priority = Highest AND resolution is EMPTY' onChange={(e) => set('jql', e.target.value)} />
              </Box>
              <Inline space="space.100" alignBlock="end">
                <Box>
                  <Label labelFor="tw-op">Breaks when the count is</Label>
                  <Select inputId="tw-op" options={OPS} value={OPS.find((o) => o.value === f.operator)} onChange={(o: { value: string }) => set('operator', o.value)} />
                </Box>
                <Box>
                  <Label labelFor="tw-thr">Number</Label>
                  <Textfield id="tw-thr" type="number" defaultValue={f.threshold ?? ''} onChange={(e) => set('threshold', e.target.value)} />
                </Box>
              </Inline>
            </Stack>
          ) : null}
          {kind === 'page_changed' ? (
            <Stack space="space.100">
              <Box>
                <Label labelFor="tw-page">Confluence page (link or page id)</Label>
                <Textfield id="tw-page" defaultValue={f.page ?? ''} placeholder="https://…/wiki/spaces/ABC/pages/123456/…" onChange={(e) => set('page', e.target.value)} />
              </Box>
              <Box>
                <Label labelFor="tw-since">Breaks if the page is edited on or after</Label>
                <DatePicker id="tw-since" placeholder="Choose a date" value={f.since} onChange={(v) => set('since', v)} />
              </Box>
            </Stack>
          ) : null}
          {kind === 'review_date' ? (
            <Box>
              <Label labelFor="tw-rev">Review this decision by</Label>
              <DatePicker id="tw-rev" placeholder="Choose a date" value={f.date} onChange={(v) => set('date', v)} />
            </Box>
          ) : null}

          <Inline space="space.100" alignBlock="center">
            <Button onClick={runPreview} isDisabled={previewing}>{previewing ? 'Checking…' : 'Check it now'}</Button>
            {preview ? (
              <Inline space="space.100" alignBlock="center">
                <Lozenge appearance={STATE_APPEARANCE[preview.state]}>{STATE_TEXT[preview.state]}</Lozenge>
                <Text>Right now: {preview.label}{preview.message ? ` — ${preview.message}` : ''}</Text>
              </Inline>
            ) : (
              <Text>Click Check it now to see the current value. You can save after that.</Text>
            )}
          </Inline>
          {error ? <ErrorMessage>{error}</ErrorMessage> : null}
        </Stack>
      </ModalBody>
      <ModalFooter>
        <Button appearance="subtle" onClick={props.onClose}>Cancel</Button>
        <Button appearance="primary" isDisabled={!preview || busy} onClick={save}>{busy ? 'Saving…' : 'Watch this assumption'}</Button>
      </ModalFooter>
    </Modal>
  );
}

// ---------- One assumption row ----------
function describe(t: Tripwire): string {
  switch (t.kind) {
    case 'issue_date':
      return `${t.params.issueKey} due date must stay on or before ${formatDate(t.params.limit)}`;
    case 'issue_status':
      return `${t.params.issueKey} must not become ${t.params.badStatuses.join(' / ')}`;
    case 'jql_count':
      return `JQL count: breaks at ${OPS.find((o) => o.value === t.params.operator)?.label} ${t.params.threshold}`;
    case 'review_date':
      return `Review by ${formatDate(t.params.date)}`;
    case 'page_changed':
      return `Page ${t.params.pageId} must not be edited on or after ${formatDate(t.params.since)}`;
  }
}

function TripwireRow(props: { t: Tripwire; canEdit: boolean; onRemove: () => Promise<boolean> }) {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const { t } = props;
  return (
    <Box xcss={rowStyle}>
      <Stack space="space.050">
        <Inline space="space.100" alignBlock="center" spread="space-between">
          <Inline space="space.100" alignBlock="center">
            <Lozenge appearance={STATE_APPEARANCE[t.state]}>{STATE_TEXT[t.state]}</Lozenge>
            <Text weight="semibold">{t.statement}</Text>
          </Inline>
          {props.canEdit ? (
            sure ? (
              <ButtonGroup label="Confirm remove">
                <Button appearance="warning" spacing="compact" isDisabled={busy} onClick={async () => { setBusy(true); if (!(await props.onRemove())) { setBusy(false); setSure(false); } }}>Stop watching</Button>
                <Button appearance="subtle" spacing="compact" onClick={() => setSure(false)}>Cancel</Button>
              </ButtonGroup>
            ) : (
              <Button appearance="subtle" spacing="compact" onClick={() => setSure(true)}>Remove</Button>
            )
          ) : null}
        </Inline>
        <Text size="small">{describe(t)}</Text>
        <Text size="small">Now: {t.last?.label ?? '—'} · checked {formatDateTime(t.last?.at)}</Text>
        {t.message ? <Text size="small">{t.state === 'tripped' ? `Broke ${formatDateTime(t.trippedAt)}: ` : ''}{t.message}</Text> : null}
      </Stack>
    </Box>
  );
}

// ---------- Respond ----------
const ACTIONS = [
  { name: 'action', value: 'reaffirm', label: 'Reaffirm: still right, keep watching' },
  { name: 'action', value: 'revise', label: 'Revise: still right, with new limits' },
  { name: 'action', value: 'supersede', label: 'Supersede: a new decision replaces it, stop watching' },
];

function RespondModal(props: { decision: Decision; onClose: () => void; onSaved: (d: Decision) => void }) {
  const [action, setAction] = useState<'reaffirm' | 'revise' | 'supersede'>('reaffirm');
  const [note, setNote] = useState('');
  const [supersededBy, setSupersededBy] = useState('');
  const [limits, setLimits] = useState<Record<string, string>>({});
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const broken = props.decision.tripwires.filter((t) => t.state === 'tripped');

  const save = async () => {
    if (sending.current) return; // a second click before the first save finishes
    if (!note.trim()) return setError('Add a short note explaining your response');
    if (action === 'supersede' && !supersededBy.trim()) return setError('Say which decision replaces this one');
    setBusy(true);
    sending.current = true;
    setError(null);
    try {
      const payload =
        action === 'supersede'
          ? { action, note, supersededBy: supersededBy.trim() }
          : { action, note, newLimits: Object.fromEntries(Object.entries(limits).filter(([, v]) => v)) };
      props.onSaved(await call<Decision>('decision.respond', payload));
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
      sending.current = false;
    }
  };

  return (
    <Modal onClose={props.onClose}>
      <ModalHeader>
        <ModalTitle>Respond to this decision</ModalTitle>
      </ModalHeader>
      <ModalBody>
        <Stack space="space.150">
          {broken.map((t) => (
            <Text key={t.id}>{t.statement}: {t.message ?? t.last?.label}</Text>
          ))}
          <Text weight="semibold">How do you want to respond?</Text>
          <RadioGroup name="action" options={ACTIONS} value={action} onChange={(e) => setAction(e.target.value as typeof action)} />
          {action !== 'supersede'
            ? broken
                .filter((t) => t.kind === 'issue_date' || t.kind === 'review_date' || t.kind === 'page_changed')
                .map((t) => (
                  <Box key={t.id}>
                    <Label labelFor={`tw-nl-${t.id}`}>New limit for "{t.statement}" (optional)</Label>
                    <DatePicker id={`tw-nl-${t.id}`} placeholder="Keep the current limit" value={limits[t.id]} onChange={(v) => setLimits((x) => ({ ...x, [t.id]: v }))} />
                  </Box>
                ))
                .concat(
                  broken
                    .filter((t) => t.kind === 'jql_count')
                    .map((t) => (
                      <Box key={t.id}>
                        <Label labelFor={`tw-nl-${t.id}`}>New threshold for "{t.statement}" (optional)</Label>
                        <Textfield id={`tw-nl-${t.id}`} type="number" placeholder="Keep the current threshold" onChange={(e) => setLimits((x) => ({ ...x, [t.id]: e.target.value }))} />
                      </Box>
                    )),
                )
            : (
                <Box>
                  <Label labelFor="tw-sup">Replaced by</Label>
                  <Textfield id="tw-sup" defaultValue="" placeholder="Title or link of the new decision" onChange={(e) => setSupersededBy(e.target.value)} />
                </Box>
              )}
          <Box>
            <Label labelFor="tw-note">Note (required)</Label>
            <TextArea id="tw-note" defaultValue="" placeholder="Why? This is kept in the decision's history." onChange={(e) => setNote(e.target.value)} />
          </Box>
          {error ? <ErrorMessage>{error}</ErrorMessage> : null}
        </Stack>
      </ModalBody>
      <ModalFooter>
        <Button appearance="subtle" onClick={props.onClose}>Cancel</Button>
        <Button appearance={action === 'supersede' ? 'warning' : 'primary'} isDisabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save response'}</Button>
      </ModalFooter>
    </Modal>
  );
}

// ---------- Card ----------
function App() {
  const [state, setState] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState<'details' | 'add' | 'respond' | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const checkNow = async () => {
    setRowError(null);
    setChecking(true);
    try {
      const d = await call<Decision>('decision.check');
      setState((s) => (s ? { ...s, decision: d } : s));
    } catch (e) {
      setRowError((e as Error).message);
    } finally {
      setChecking(false);
    }
  };

  const load = useCallback(async () => {
    setError(null);
    try {
      setState(await call<Loaded>('decision.get'));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const onSaved = (d: Decision) => {
    setModal(null);
    setState((s) => (s ? { ...s, decision: d } : s));
  };

  const remove = async (id: string) => {
    setRowError(null);
    try {
      onSaved(await call<Decision>('tripwire.remove', { tripwireId: id }));
      return true;
    } catch (e) {
      setRowError((e as Error).message);
      return false;
    }
  };

  if (error)
    return (
      <SectionMessage appearance="error" title="Tripwire couldn't load">
        <Text>{error}</Text>
        <Button onClick={load}>Try again</Button>
      </SectionMessage>
    );
  if (!state)
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" label="Loading decision" />
        <Text>Loading decision…</Text>
      </Inline>
    );

  const { decision: d, canEdit, me } = state;

  return (
    <Box xcss={cardStyle}>
      {!d ? (
        <Stack space="space.150">
          <Heading size="small">{COPY.emptyTitle}</Heading>
          <Text>{COPY.emptyBody}</Text>
          {canEdit ? (
            <Box>
              <Button appearance="primary" onClick={() => setModal('details')}>Record decision</Button>
            </Box>
          ) : (
            <Text>{COPY.readOnly}</Text>
          )}
        </Stack>
      ) : (
        <Stack space="space.150">
          <Inline space="space.100" alignBlock="center" spread="space-between">
            <Inline space="space.100" alignBlock="center">
              <Lozenge appearance={HEALTH_APPEARANCE[d.health]} isBold>{HEALTH_TEXT[d.health]}</Lozenge>
              <Heading size="small">{d.title}</Heading>
            </Inline>
            {canEdit && d.health !== 'superseded' ? <Button appearance="subtle" onClick={() => setModal('details')}>Edit</Button> : null}
          </Inline>
          <Inline space="space.100" alignBlock="center">
            <Text size="small">Owner</Text>
            <User accountId={d.ownerId} />
            <Text size="small">· Decided {formatDate(d.decidedOn)} · Checked {formatDateTime(d.lastCheckedAt)}</Text>
          </Inline>

          <Heading size="xsmall">
            {d.tripwires.length === 0
              ? 'Assumptions'
              : (() => {
                  const n = d.tripwires.length;
                  const broken = d.tripwires.filter((t) => t.state === 'tripped').length;
                  const unknown = d.tripwires.filter((t) => t.state === 'unknown').length;
                  if (broken === 0 && unknown === 0) return `Assumptions (all ${n} hold)`;
                  const parts = [];
                  if (broken) parts.push(`${broken} of ${n} no longer ${broken === 1 ? 'holds' : 'hold'}`);
                  if (unknown) parts.push(`${unknown} can't be checked`);
                  return `Assumptions (${parts.join(' · ')})`;
                })()}
          </Heading>
          {d.tripwires.length === 0 ? <Text>{COPY.noTripwires}</Text> : null}
          <Stack>
            {d.tripwires.map((t) => (
              <TripwireRow key={t.id} t={t} canEdit={canEdit && d.health !== 'superseded'} onRemove={() => remove(t.id)} />
            ))}
          </Stack>
          {rowError ? <ErrorMessage>{rowError}</ErrorMessage> : null}

          {d.revisitIssueKey && !d.revisitIssueKey.startsWith('pending:') ? (
            <SectionMessage appearance="warning" title="This decision needs a response">
              <Text>
                Revisit item <Link href={`/browse/${d.revisitIssueKey}`} openNewTab>{d.revisitIssueKey}</Link> was created in Jira.{canEdit ? ' Choose Respond below.' : ''}
              </Text>
            </SectionMessage>
          ) : null}
          {d.health === 'superseded' ? <SectionMessage appearance="information" title="Superseded"><Text>Replaced by: {d.supersededBy}</Text></SectionMessage> : null}
          {d.lastError ? <SectionMessage appearance="error" title="Last check had a problem"><Text>{d.lastError}</Text></SectionMessage> : null}

          <ButtonGroup label="Decision actions">
            {canEdit && (d.health === 'at_risk' || d.health === 'needs_review') ? (
              <Button appearance="primary" onClick={() => setModal('respond')}>Respond</Button>
            ) : null}
            {canEdit && d.health !== 'superseded' ? (
              <Button onClick={() => setModal('add')} isDisabled={d.tripwires.length >= 10}>{d.tripwires.length >= 10 ? 'Up to 10 assumptions' : 'Add assumption'}</Button>
            ) : null}
            {canEdit && d.tripwires.length > 0 && d.health !== 'superseded' ? (
              <Button appearance="subtle" onClick={checkNow} isDisabled={checking}>{checking ? 'Checking…' : 'Check now'}</Button>
            ) : null}
          </ButtonGroup>

          {d.history.length > 0 ? (
            <Stack space="space.050">
              <Heading size="xxsmall">Recent activity</Heading>
              {d.history.slice(0, 5).map((h, i) => (
                <Text key={`${h.at}-${i}`} size="small">{formatDateTime(h.at)} · {h.detail}</Text>
              ))}
            </Stack>
          ) : null}
          {!canEdit ? <Text size="small">{COPY.readOnly}</Text> : null}
        </Stack>
      )}

      <ModalTransition>
        {modal === 'details' ? <DetailsModal initial={d ?? undefined} me={me} onClose={() => setModal(null)} onSaved={onSaved} /> : null}
        {modal === 'respond' && d ? <RespondModal decision={d} onClose={() => setModal(null)} onSaved={onSaved} /> : null}
        {modal === 'add' ? <AddTripwireModal onClose={() => setModal(null)} onSaved={onSaved} /> : null}
      </ModalTransition>
    </Box>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
