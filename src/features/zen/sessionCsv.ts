import type { FocusSession } from '../../types/shared';

function csvText(value: string | null | undefined) {
  const text = value ?? '';
  const safe = /^[\s\uFEFF]*[=@+-]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function downloadSessionCsv(sessions: FocusSession[], scope: 'account' | 'device') {
  const lines = ['ID,Date,DurationSeconds,Phase,TaskTitle,TaskTag'];
  for (const session of sessions) {
    lines.push([
      csvText(session.id), csvText(session.completedAt), String(session.duration),
      csvText(session.phase), csvText(session.taskTitle), csvText(session.taskTag),
    ].join(','));
  }
  const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'focusedbar-' + scope + '-history.csv';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

