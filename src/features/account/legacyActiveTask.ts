const legacyKey = (scope: string) => 'focusedbar-' + scope + '-active-task-id';

export function readLegacyActiveTask(scope: string): string | null {
  try {
    const raw = localStorage.getItem(legacyKey(scope));
    const id: unknown = raw === null ? null : JSON.parse(raw);
    return typeof id === 'string' ? id : null;
  } catch {
    return null;
  }
}

export function retireLegacyActiveTask(scope: string, migratedId: string) {
  try {
    if (readLegacyActiveTask(scope) === migratedId) localStorage.removeItem(legacyKey(scope));
  } catch {
    // A later account load can retry cleanup after verifying the cloud selection.
  }
}
