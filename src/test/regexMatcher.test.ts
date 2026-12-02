import { matchRegexRule } from '../engine/regexMatcher';
import type { RiskRule } from '../rules/types';

const rule: RiskRule = {
  id: 'NET-002',
  category: 'Network / API Calls',
  severity: 'Critical',
  matchType: 'regex',
  pattern: 'rejectUnauthorized\\s*:\\s*false',
  languages: ['typescript'],
  message: 'TLS off',
  explanation: 'why',
};

describe('regexMatcher', () => {
  it('returns ranged matches with base line offset', () => {
    const text = 'const opts = { rejectUnauthorized: false };';
    const matches = matchRegexRule(rule, {
      text,
      baseLine: 10,
      baseChar: 0,
      isAiSourced: true,
    });
    expect(matches).toHaveLength(1);
    expect(matches[0].range.startLine).toBe(10);
    expect(matches[0].isAiSourced).toBe(true);
  });

  it('returns empty on invalid pattern', () => {
    const bad = { ...rule, pattern: '(' };
    expect(
      matchRegexRule(bad, { text: 'x', baseLine: 0, baseChar: 0, isAiSourced: false })
    ).toEqual([]);
  });
});
