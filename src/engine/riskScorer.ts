import { SEVERITY_RANK, type RiskMatch, type Severity } from '../rules/types';

/**
 * Deduplicate overlapping matches of the same rule on the same range.
 */
export function dedupeMatches(matches: RiskMatch[]): RiskMatch[] {
  const seen = new Set<string>();
  const result: RiskMatch[] = [];

  for (const match of matches) {
    const key = [
      match.ruleId,
      match.range.startLine,
      match.range.startChar,
      match.range.endLine,
      match.range.endChar,
    ].join(':');

    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(match);
  }

  return result;
}

export function filterByMinSeverity(
  matches: RiskMatch[],
  minSeverity: Severity
): RiskMatch[] {
  const minRank = SEVERITY_RANK[minSeverity];
  return matches.filter((m) => SEVERITY_RANK[m.severity] >= minRank);
}

export function sortBySeverityThenLocation(matches: RiskMatch[]): RiskMatch[] {
  return [...matches].sort((a, b) => {
    const sev = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
    if (sev !== 0) {
      return sev;
    }
    if (a.range.startLine !== b.range.startLine) {
      return a.range.startLine - b.range.startLine;
    }
    return a.range.startChar - b.range.startChar;
  });
}

export function countCriticalAndHigh(matches: RiskMatch[]): number {
  return matches.filter((m) => m.severity === 'Critical' || m.severity === 'High').length;
}
