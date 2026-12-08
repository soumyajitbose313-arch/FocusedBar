import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { TimerState, TimerTask } from '../../../types/shared';
import {
  completionQueuedEvent, initializeAccountTimer, readAccountTimer, transitionAccountTimer,
} from '../completionOutbox';
import type { AccountTimerRecord } from '../completionOutbox';
import { retireLegacyTimerState } from '../timerStorage';

export function useAccountTimer(scope: string | undefined, initialState: TimerState) {
  const [record, setRecord] = useState<AccountTimerRecord>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const latest = useRef<AccountTimerRecord | undefined>(undefined);
  const connection = useRef<{ controller: AbortController; channel: BroadcastChannel | null } | null>(null);
  const busy = useRef(false);
  const failed = useRef(false);

  const receive = useCallback((incoming: AccountTimerRecord) => {
    if (latest.current?.scope === incoming.scope && latest.current.revision >= incoming.revision) return;
    latest.current = incoming;
    setRecord(incoming);
  }, []);

  useLayoutEffect(() => {
    if (!scope) return;
    const controller = new AbortController();
    const { signal } = controller;
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('focusedbar-timer') : null;
    connection.current = { controller, channel };
    busy.current = false;
    failed.current = false;

    function reportFailure() {
      if (signal.aborted) return;
      failed.current = true;
      setError('Timer changes could not be saved on this device.');
    }

    const read = () => {
      void readAccountTimer(scope).then((incoming) => {
        if (!signal.aborted && incoming) receive(incoming);
      }).catch(reportFailure);
    };
    if (channel) channel.onmessage = ({ data }) => { if (data === scope) read(); };
    window.addEventListener('focus', read);
    void initializeAccountTimer(scope, initialState).then((incoming) => {
      if (signal.aborted) return;
      retireLegacyTimerState(scope);
      receive(incoming);
    }).catch(reportFailure);

    return () => {
      controller.abort();
      channel?.close();
      window.removeEventListener('focus', read);
      connection.current = null;
    };
  }, [attempt, initialState, receive, scope]);

  const transition = useCallback(async (
    update: (state: TimerState) => TimerState,
    localTask?: TimerTask | null,
    onFocusComplete?: () => void,
    onTransition?: (previous: TimerState, next: TimerState) => void,
  ) => {
    const current = latest.current;
    const session = connection.current;
    if (!session || !scope || current?.scope !== scope || busy.current || failed.current) return;
    const { signal } = session.controller;
    busy.current = true;
    try {
      const { record: saved, changed } = await transitionAccountTimer(current, update, signal, localTask);
      if (signal.aborted) return;
      receive(saved);
      if (changed) {
        session.channel?.postMessage(scope);
        if (saved.state.status === 'completed' && current.state.status !== 'completed') {
          window.dispatchEvent(new CustomEvent(completionQueuedEvent, { detail: scope }));
          if (saved.state.phase === 'focus') onFocusComplete?.();
        }
        if (current.state.status !== saved.state.status) onTransition?.(current.state, saved.state);
      }
    } catch {
      if (!signal.aborted) {
        failed.current = true;
        setError('Timer changes could not be saved on this device.');
      }
    } finally {
      if (!signal.aborted) busy.current = false;
    }
  }, [receive, scope]);

  return {
    state: scope && record?.scope === scope ? record.state : undefined,
    transition,
    error,
    retry: () => {
      setError('');
      setAttempt((value) => value + 1);
    },
  };
}
