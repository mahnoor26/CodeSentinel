import type { RiskMatch } from '../rules/types';

const IGNORE_LINE =
  /\/\/\s*ai-risk-ignore-line(?:\s+([A-Za-z0-9_-]+(?:\s*,\s*[A-Za-z0-9_-]+)*))?/i;
const IGNORE_NEXT =
  /\/\/\s*ai-risk-ignore-next-line(?:\s+([A-Za-z0-9_-]+(?:\s*,\s*[A-Za-z0-9_-]+)*))?/i;
const IGNORE_FILE =
  /\/\/\s*ai-risk-ignore-file(?:\s+([A-Za-z0-9_-]+(?:\s*,\s*[A-Za-z0-9_-]+)*))?/i;

function parseRuleIds(raw?: string): string[] | 'all' {
  if (!raw || !raw.trim()) {
    return 'all';
  }
  return raw
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}

export interface FileSuppressions {
  /** rule ids suppressed for the whole file, or 'all' */
  file: Set<string> | 'all';
  /** line (0-based) -> rule ids or 'all' */
  lines: Map<number, Set<string> | 'all'>;
}

export function parseSuppressions(documentText: string): FileSuppressions {
  const lines = documentText.split(/\r?\n/);
  const result: FileSuppressions = {
    file: new Set(),
    lines: new Map(),
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const fileMatch = IGNORE_FILE.exec(line);
    if (fileMatch) {
      const ids = parseRuleIds(fileMatch[1]);
      if (ids === 'all') {
        result.file = 'all';
      } else if (result.file !== 'all') {
        for (const id of ids) {
          result.file.add(id);
        }
      }
    }

    const lineMatch = IGNORE_LINE.exec(line);
    if (lineMatch) {
      mergeLineSuppression(result.lines, i, parseRuleIds(lineMatch[1]));
    }

    const nextMatch = IGNORE_NEXT.exec(line);
    if (nextMatch) {
      mergeLineSuppression(result.lines, i + 1, parseRuleIds(nextMatch[1]));
    }
  }

  return result;
}

function mergeLineSuppression(
  map: Map<number, Set<string> | 'all'>,
  line: number,
  ids: string[] | 'all'
): void {
  if (line < 0) {
    return;
  }
  const existing = map.get(line);
  if (ids === 'all' || existing === 'all') {
    map.set(line, 'all');
    return;
  }
  const set = existing ?? new Set<string>();
  for (const id of ids) {
    set.add(id);
  }
  map.set(line, set);
}

export function isSuppressed(
  match: RiskMatch,
  suppressions: FileSuppressions
): boolean {
  const ruleId = match.ruleId.toUpperCase();

  if (suppressions.file === 'all') {
    return true;
  }
  if (suppressions.file instanceof Set && suppressions.file.has(ruleId)) {
    return true;
  }

  const lineSup = suppressions.lines.get(match.range.startLine);
  if (!lineSup) {
    return false;
  }
  if (lineSup === 'all') {
    return true;
  }
  return lineSup.has(ruleId);
}

export function applySuppressions(
  matches: RiskMatch[],
  documentText: string
): RiskMatch[] {
  const suppressions = parseSuppressions(documentText);
  return matches.filter((m) => !isSuppressed(m, suppressions));
}
