import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { downloadJson } from '../../lib/downloadJson';
import type { Preferences } from '../../types/shared';
import { useAuth } from '../auth/authState';
import { loadTimerState } from '../timer/timerStorage';
import { accountRequests } from './accountRepository';
import { useAccountWorkspace } from './accountWorkspace';
import {
  prepareImportDraft, guestSourceId, readGuestArchive, readGuestArchiveValues, readImportDraft, removeImportDraft,
  selectGuestData, selectionTooLarge,
} from './guestImport';
import type { GuestImportReceipt, GuestImportRequest } from './guestImport';

interface Props {
  onClose: () => void;
  onImported: () => void;
}

const preferenceLabels: Record<keyof Preferences, string> = {
  theme: 'Theme', focusDuration: 'Focus minutes', shortBreakDuration: 'Short break minutes',
  longBreakDuration: 'Long break minutes', cyclesBeforeLongBreak: 'Cycles before long break',
  autoStartNextPhase: 'Auto-start', breathingGuidance: 'Breathing guidance',
  continuousAmbience: 'Continuous ambience', reducedMotion: 'Reduced motion', customAccent: 'Accent',
};

function countLabel(count: number, label: string) {
  return count + ' ' + label + (count === 1 ? '' : 's');
}

function preferenceValue(value: Preferences[keyof Preferences]) {
  if (typeof value === 'boolean') return value ? 'On' : 'Off';
  return value ?? 'Default';
}

function readPreview() {
  try {
    return readGuestArchive();
  } catch {
    return null;
  }
}

function guestTimerIsRunning() {
  return loadTimerState()?.status === 'running';
}

export function GuestImportDialog({ onClose, onImported }: Props) {
  const { userId } = useAuth();
  const account = useAccountWorkspace();
  const scope = account?.scope;
  const [archive, setArchive] = useState(readPreview);
  const [draft, setDraft] = useState<GuestImportRequest | null>(null);
  const [receipt, setReceipt] = useState<GuestImportReceipt | null>(null);
  const [selectedExamples, setSelectedExamples] = useState(new Set<string>());
  const [includePreferences, setIncludePreferences] = useState(false);
  const [excludeInvalid, setExcludeInvalid] = useState(false);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [needsReview, setNeedsReview] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  const close = useCallback(() => {
    if (!inFlight.current) onClose();
  }, [onClose]);

  const handleRecoveredImport = useEffectEvent(onImported);

  useEffect(() => {
    if (!scope || !userId) return;
    const current = new AbortController();
    controller.current = current;
    const { signal } = current;

    async function checkPreviousImport(owner: string, storageScope: string) {
      try {
        const savedDraft = readImportDraft(storageScope);
        setDraft(savedDraft);
        const source = savedDraft?.source_archive_id ?? guestSourceId();
        if (!source) return;
        const requests = await accountRequests(owner, signal);
        const saved = await requests.readGuestImportReceipt(source);
        if (signal.aborted || !saved) return;
        setReceipt(saved);
        if (savedDraft) {
          removeImportDraft(storageScope, savedDraft.request_id);
          handleRecoveredImport();
        }
      } catch {
        if (!signal.aborted) setError('Previous import status could not be checked. You can retry safely.');
      } finally {
        if (!signal.aborted) setChecking(false);
      }
    }

    void checkPreviousImport(userId, scope);
    return () => current.abort();
  }, [scope, userId]);

  const selection = archive ? selectGuestData(archive, selectedExamples, includePreferences) : null;
  const isEmpty = !selection || (!selection.tasks.length && !selection.sessions.length && !selection.preferences);
  const oversized = Boolean(!draft && selection && selectionTooLarge(selection));
  const hasInvalid = Boolean(archive && (archive.excluded || archive.unreadable.length));

  function resetSelection() {
    setIncludePreferences(false);
    setExcludeInvalid(false);
    setSelectedExamples(new Set());
  }

  async function submit() {
    const signal = controller.current?.signal;
    if (!scope || !userId || !signal || !account?.snapshot || account.busy || inFlight.current || receipt
      || needsReview || checking || (!draft && (isEmpty || oversized || (hasInvalid && !excludeInvalid)))) return;

    if (!draft) {
      if (guestTimerIsRunning()) {
        setError('Finish or stop the running guest timer in the guest workspace before importing.');
        return;
      }
      try {
        const latest = readGuestArchiveValues();
        if (latest.tasks !== archive?.raw.tasks || latest.sessions !== archive.raw.sessions
          || latest.preferences !== archive.raw.preferences) {
          setArchive(readPreview());
          resetSelection();
          setError('Guest data changed while the preview was open. Review it before importing.');
          return;
        }
      } catch {
        setError('Guest storage could not be read. Download the preview backup to keep a copy.');
        return;
      }
    }

    inFlight.current = true;
    setBusy(true);
    setError('');
    let request = draft;
    try {
      if (!request && selection) {
        const prepared = await prepareImportDraft(scope, selection, account.snapshot, signal);
        signal.throwIfAborted();
        request = prepared.request;
        setDraft(request);
        if (prepared.alreadyPrepared) {
          setError('There is already a saved import request from another tab. Review it before retrying.');
          return;
        }
      }
      if (!request) return;
      const requests = await accountRequests(userId, signal);
      const saved = await requests.importGuestData(request);
      signal.throwIfAborted();
      setReceipt(saved);
      try {
        removeImportDraft(scope, request.request_id);
      } catch {
        // The cloud receipt still deduplicates this request.
      }
      onImported();
    } catch (failure) {
      if (signal.aborted) return;
      const message = failure && typeof failure === 'object' && 'message' in failure ? failure.message : '';
      if (!request) {
        setError('The import draft could not be saved on this device. Download a guest backup to keep a copy.');
      } else if (message === 'HISTORY_CLEARED' || message === 'VERSION_CONFLICT') {
        setNeedsReview(true);
        setError('Your account history or preferences changed. Refresh the account and review the selection again.');
      } else if (message === 'IDEMPOTENCY_CONFLICT') {
        setError('A different selection was saved for this archive. Reopen the preview to check its receipt.');
      } else if (message === 'VALIDATION_ERROR') {
        setNeedsReview(true);
        setError('The cloud rejected this selection. Download a backup or review the selection again.');
      } else {
        setError('The import was not confirmed. Retry this same request to check whether it was saved.');
      }
    } finally {
      inFlight.current = false;
      if (!signal.aborted) setBusy(false);
    }
  }

  async function reviewAgain() {
    const signal = controller.current?.signal;
    if (!scope || !draft || !account || !signal || account.busy || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await account.refresh();
      if (signal.aborted) return;
      removeImportDraft(scope, draft.request_id);
      setDraft(null);
      setNeedsReview(false);
      setArchive(readPreview());
      resetSelection();
      setError('');
    } catch {
      if (!signal.aborted) setError('The preview could not be reset. Your draft is still saved on this device.');
    } finally {
      inFlight.current = false;
      if (!signal.aborted) setBusy(false);
    }
  }

  return (
    <Dialog isOpen onClose={close} title="Import guest data" showCloseButton={!busy} lockBodyScroll={false}>
      <div className="max-h-[65dvh] space-y-4 overflow-y-auto text-sm" style={{ color: 'var(--color-strong-text)' }}>
        {checking && <p role="status">Checking for an earlier import…</p>}
        {receipt && (
          <p role="status">
            Imported {countLabel(receipt.task_count, 'task')} and {countLabel(receipt.session_count, 'session')}.
            {receipt.preferences_applied ? ' Guest preferences were applied.' : ' Account preferences were kept.'}
          </p>
        )}
        {!checking && !receipt && draft && (
          <p>
            Your saved request contains {countLabel(draft.tasks.length, 'task')} and {countLabel(draft.sessions.length, 'session')}.
            {draft.preferences ? ' It includes guest preferences.' : ' It keeps account preferences.'}
          </p>
        )}
        {!checking && !receipt && !draft && (archive ? (
          <>
            <p>
              Add {countLabel(selection?.tasks.length ?? 0, 'task')} and {countLabel(archive.sessions.length, 'session')} to this account.
              Each browser archive can be imported once per account. The original guest data stays on this device.
            </p>
            {archive.untouchedExamples > 0 && <p>{countLabel(archive.untouchedExamples, 'untouched example task')} will be skipped.</p>}
            {archive.editedExamples.length > 0 && (
              <fieldset className="space-y-2">
                <legend className="mb-2 font-medium">Choose edited example tasks to include</legend>
                {archive.editedExamples.map((task) => (
                  <label key={task.id} className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={selectedExamples.has(task.id)}
                      onChange={({ target }) => {
                        const next = new Set(selectedExamples);
                        if (target.checked) next.add(task.id);
                        else next.delete(task.id);
                        setSelectedExamples(next);
                      }}
                    />
                    <span className="break-all">{task.title}</span>
                  </label>
                ))}
              </fieldset>
            )}
            {archive.preferences && (
              <div className="space-y-2">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={includePreferences} onChange={({ target }) => setIncludePreferences(target.checked)} />
                  Replace account preferences with guest preferences
                </label>
                {includePreferences && (
                  <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 rounded-lg p-2">
                    {(Object.keys(preferenceLabels) as (keyof Preferences)[])
                      .filter((key) => archive.preferences?.[key] !== account?.snapshot?.preferences[key])
                      .map((key) => (
                        <div key={key} className="contents">
                          <dt>{preferenceLabels[key]}</dt>
                          <dd>{preferenceValue(archive.preferences![key])}</dd>
                        </div>
                      ))}
                  </dl>
                )}
              </div>
            )}
            {hasInvalid && (
              <label className="flex items-start gap-2">
                <input className="mt-1" type="checkbox" checked={excludeInvalid} onChange={({ target }) => setExcludeInvalid(target.checked)} />
                <span>
                  Skip {countLabel(archive.excluded, 'invalid or duplicate record')}
                  {archive.unreadable.length > 0 && ' and unreadable ' + archive.unreadable.join(', ')}.
                  The backup includes their original values.
                </span>
              </label>
            )}
            {oversized && <p role="alert">This archive exceeds the import limit. Download the full guest backup below.</p>}
            {isEmpty && <p>There is no eligible guest data selected.</p>}
          </>
        ) : <p>Guest data could not be read from this device.</p>)}
        {error && <p role="alert">{error}</p>}
        {!receipt && !account?.snapshot && !checking && <p>Wait for the account workspace to load before importing.</p>}
        <div className="flex flex-wrap justify-end gap-2">
          {archive && Object.values(archive.raw).some((value) => value !== null) && (
            <Button
              type="button" size="sm" variant="ghost" disabled={busy}
              onClick={() => downloadJson({ schemaVersion: 1, savedBrowserValues: archive.raw }, 'focusedbar-guest-backup.json')}
            >
              Download guest backup
            </Button>
          )}
          {!receipt && (needsReview ? (
            <Button type="button" size="sm" disabled={busy || account?.busy} onClick={() => void reviewAgain()}>Review again</Button>
          ) : (
            <Button
              type="button" size="sm"
              disabled={checking || busy || account?.busy || !account?.snapshot || (!draft && (isEmpty || oversized || (hasInvalid && !excludeInvalid)))}
              onClick={() => void submit()}
            >
              {busy ? 'Importing…' : draft ? 'Retry import' : 'Confirm import'}
            </Button>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
