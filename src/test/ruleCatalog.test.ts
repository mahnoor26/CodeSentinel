import { filterEnabledRules, mergeRuleCatalog } from '../rules/ruleCatalog';
import type { RiskRule } from '../rules/types';

const base: RiskRule = {
  id: 'SQL-001',
  category: 'SQL / Injection',
  severity: 'Critical',
  matchType: 'regex',
  pattern: 'SELECT',
  languages: ['typescript', 'javascript'],
  message: 'm',
  explanation: 'e',
};

describe('ruleCatalog', () => {
  it('merges custom override by id', () => {
    const custom: RiskRule = { ...base, message: 'overridden' };
    const merged = mergeRuleCatalog([base], [custom]);
    expect(merged).toHaveLength(1);
    expect(merged[0].message).toBe('overridden');
  });

  it('adds new custom rules', () => {
    const custom: RiskRule = { ...base, id: 'CUSTOM-001' };
    expect(mergeRuleCatalog([base], [custom])).toHaveLength(2);
  });

  it('filters disabled rules and languages', () => {
    const rules = [
      base,
      { ...base, id: 'EVAL-001', languages: ['python'] },
    ];
    const enabled = filterEnabledRules(rules, ['SQL-001'], 'typescript');
    expect(enabled.map((r) => r.id)).toEqual([]);
  });

  it('allows empty languages list for all languages', () => {
    const rules = [{ ...base, id: 'ANY', languages: [] }];
    expect(filterEnabledRules(rules, [], 'typescript')).toHaveLength(1);
  });
});

