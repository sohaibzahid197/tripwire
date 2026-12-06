import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, Stack, Text, Heading, Inline } from '@forge/react';
import { invoke } from '@forge/bridge';

const App = () => {
  const [state, setState] = useState(null);
  const [out, setOut] = useState('');
  const load = () => invoke('getState').then(setState);
  useEffect(() => { load(); }, []);
  const show = (p) => p.then((r) => { setOut(JSON.stringify(r)); load(); }).catch((e) => setOut(`ERR ${e.message}`));
  if (!state) return <Text>Loading…</Text>;
  return (
    <Stack space="space.100">
      <Heading size="small">Tripwire POC</Heading>
      <Inline space="space.100">
        <Button onClick={() => show(invoke('runNow'))}>Run check now</Button>
        <Button onClick={() => show(invoke('linkIssue', { issueKey: 'MSD-1' }))}>Link MSD-1</Button>
        <Button onClick={() => show(invoke('jqlLinked'))}>JQL linked</Button>
        <Button onClick={() => show(invoke('twgProbe'))}>TWG probe</Button>
        <Button onClick={() => show(invoke('pagePropWrite'))}>Page prop</Button>
        <Button onClick={() => show(invoke('cqlAsUser'))}>CQL</Button>
      </Inline>
      {state.issueKey ? <Text>Issue {state.issueKey} link: {JSON.stringify(state.link)}</Text> : null}
      {state.history.slice(0, 3).map((r, i) => (
        <Text key={i}>{r.at} · {r.source} · {r.error ? `ERROR ${r.error}` : `count=${r.count}`}</Text>
      ))}
      {out ? <Text>Result: {out}</Text> : null}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
