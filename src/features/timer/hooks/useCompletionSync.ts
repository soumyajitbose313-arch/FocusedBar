import { useEffect, useRef, useState } from 'react';
import { accountRequests } from '../../account/accountRepository';
import { useAuth } from '../../auth/authState';
import { removeSyncedDeviceSessions } from '../timerStorage';
import { acknowledgeCompletion, completionAcknowledgedEvent, completionQueuedEvent, listCompletions } from '../completionOutbox';

function syncNotice(pending: boolean, rejected: boolean, deviceOnly: boolean) {
  if (pending) return 'Session sync is pending.';
  if (rejected) return 'A session could not be synced. Its record is saved on this device.';
  if (deviceOnly) return 'A session is saved only on this device and is available in Device CSV.';
  return '';
}

export function useCompletionSync(scope?: string, refreshWorkspace?: () => Promise<void>) {
  const { userId } = useAuth();
  const [notice, setNotice] = useState('');
  const retry = useRef<() => void>(() => {});
  const refresh = useRef(refreshWorkspace);

  useEffect(() => { refresh.current = refreshWorkspace; }, [refreshWorkspace]);

  useEffect(() => {
    if (!scope || !userId) return;
    const ownerScope = scope;
    const ownerId = userId;
    const controller = new AbortController();
    const { signal } = controller;
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('focusedbar-session-sync') : null;
    let running = false;
    let rerun = false;
    let attempts = 0;
    let timeout: number | undefined;

    async function drain() {
      if (signal.aborted) return;
      if (running) { rerun = true; return; }
      running = true;
      let saved = false;
      let settled = false;
      let pending = false;
      try {
        const entries = await listCompletions(ownerScope);
        signal.throwIfAborted();
        const confirmedIds = new Set(entries.filter((entry) => entry.status === 'saved').map((entry) => entry.id));
        removeSyncedDeviceSessions(ownerScope, confirmedIds);
        const queued = entries.filter((entry) => entry.status === 'pending');
        let rejected = entries.some((entry) => entry.status === 'rejected');
        const deviceOnly = entries.some((entry) => entry.status === 'device');
        pending = queued.length > 0;
        if (pending && navigator.onLine) {
          setNotice('Session sync is pending.');
          const requests = await accountRequests(ownerId, signal);
          for (const entry of queued) {
            const outcome = await requests.recordCompletion(entry.payload);
            signal.throwIfAborted();
            if (outcome === 'saved') {
              await acknowledgeCompletion(entry, 'saved');
              removeSyncedDeviceSessions(ownerScope, new Set([entry.id]));
              saved = true;
            } else {
              await acknowledgeCompletion(entry, 'rejected');
              rejected = true;
            }
            settled = true;
          }
          pending = false;
          attempts = 0;
        }
        if (!signal.aborted) setNotice(syncNotice(pending, rejected, deviceOnly));
      } catch {
        if (!signal.aborted) {
          setNotice(pending ? 'Session sync is pending. Try again when connected.' : 'Session sync storage is unavailable.');
          if (pending && navigator.onLine && attempts < 5) {
            window.clearTimeout(timeout);
            const delay = Math.min(30_000, 1_000 * 2 ** attempts);
            attempts += 1;
            timeout = window.setTimeout(() => void drain(), delay);
          }
        }
      } finally {
        running = false;
        if (!signal.aborted) {
          if (saved) void refresh.current?.();
          if (settled) channel?.postMessage({ scope: ownerScope, settled: true });
        }
        if (rerun) { rerun = false; void drain(); }
      }
    }

    const retryNow = () => {
      attempts = 0;
      window.clearTimeout(timeout);
      void drain();
    };
    retry.current = retryNow;
    const onQueued = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== ownerScope) return;
      channel?.postMessage({ scope: ownerScope, settled: false });
      retryNow();
    };
    if (channel) {
      channel.onmessage = ({ data }) => {
        if (data?.scope !== ownerScope) return;
        if (data.settled) {
          void refresh.current?.();
          window.dispatchEvent(new CustomEvent(completionAcknowledgedEvent, { detail: ownerScope }));
        }
        // The writer owns the immediate upload. Other tabs display the same queue state.
        void listCompletions(ownerScope).then((entries) => {
          if (signal.aborted) return;
          setNotice(syncNotice(
            entries.some((entry) => entry.status === 'pending'),
            entries.some((entry) => entry.status === 'rejected'),
            entries.some((entry) => entry.status === 'device'),
          ));
        }).catch(() => {});
      };
    }
    window.addEventListener(completionQueuedEvent, onQueued);
    window.addEventListener('online', retryNow);
    window.addEventListener('focus', retryNow);
    queueMicrotask(retryNow);
    return () => {
      controller.abort();
      channel?.close();
      window.clearTimeout(timeout);
      window.removeEventListener(completionQueuedEvent, onQueued);
      window.removeEventListener('online', retryNow);
      window.removeEventListener('focus', retryNow);
      retry.current = () => {};
    };
  }, [scope, userId]);

  return { notice, retry: () => retry.current() };
}

