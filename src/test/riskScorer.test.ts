import {
  countCriticalAndHigh,
  dedupeMatches,
  filterByMinSeverity,
  sortBySeverityThenLocation,
} from '../engine/riskScorer';
import type { RiskMatch } from '../rules/types';

function match(partial: Partial<RiskMatch> & Pick<RiskMatch, 'ruleId' | 'severity'>): RiskMatch {
  return {
    category: 'Test',
    range: { startLine: 0, startChar: 0, endLine: 0, endChar: 5 },
    message: 'msg',
    explanation: 'why',
    isAiSourced: false,
    ...partial,
  };
}

describe('riskScorer', () => {
  it('dedupes identical rule+range', () => {
    const a = match({ ruleId: 'SQL-001', severity: 'Critical' });
    const b = match({ ruleId: 'SQL-001', severity: 'Critical' });
    expect(dedupeMatches([a, b])).toHaveLength(1);
  });

  it('filters by min severity', () => {
    const matches = [
      match({ ruleId: 'A', severity: 'Low' }),
      match({ ruleId: 'B', severity: 'Medium' }),
      match({ ruleId: 'C', severity: 'Critical' }),
    ];
    expect(filterByMinSeverity(matches, 'Medium').map((m) => m.ruleId)).toEqual(['B', 'C']);
  });

  it('sorts critical first then by line', () => {
    const matches = [
      match({ ruleId: 'L', severity: 'Low', range: { startLine: 1, startChar: 0, endLine: 1, endChar: 1 } }),
      match({ ruleId: 'C', severity: 'Critical', range: { startLine: 5, startChar: 0, endLine: 5, endChar: 1 } }),
      match({ ruleId: 'H', severity: 'High', range: { startLine: 2, startChar: 0, endLine: 2, endChar: 1 } }),
    ];
    expect(sortBySeverityThenLocation(matches).map((m) => m.ruleId)).toEqual(['C', 'H', 'L']);
  });

  it('counts critical and high', () => {
    const matches = [
      match({ ruleId: 'A', severity: 'Critical' }),
      match({ ruleId: 'B', severity: 'High' }),
      match({ ruleId: 'C', severity: 'Medium' }),
    ];
    expect(countCriticalAndHigh(matches)).toBe(2);
  });
});
