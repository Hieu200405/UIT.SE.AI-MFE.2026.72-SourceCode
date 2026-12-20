import { useMemo, useState } from 'react';
import { createFacadeClient } from '@app/facade-client';
import type { RemoteProps, Scenario } from '@app/shared-types';
import { ChatScreen } from './ui/ChatScreen';
import { PracticeScreen } from './ui/PracticeScreen';
import './styles.css';


const DEFAULTS: RemoteProps = { facadeUrl: 'http://localhost:4000', flags: { hint: true, micButton: true } };

export default function ChatApp(props: Partial<RemoteProps>) {
  const cfg = { ...DEFAULTS, ...props };
  const client = useMemo(() => createFacadeClient({ baseUrl: cfg.facadeUrl, accountCookies: props.accountId !== undefined, accountId: props.accountId }), [cfg.facadeUrl, props.accountId]);
  const [scenario, setScenario] = useState<Scenario | null>(null);
  return (
    <section data-testid="chat" className="chat:cutit-shell">
      {scenario
        ? <ChatScreen client={client} scenario={scenario} flags={cfg.flags} idleTimeoutMs={cfg.streamIdleTimeoutMs} onBack={() => setScenario(null)} />
        : <PracticeScreen client={client} onPick={setScenario} />}
    </section>
  );
}
