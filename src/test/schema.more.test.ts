import { validateCustomRulesFile } from '../rules/schema';

describe('validateCustomRulesFile edge cases', () => {
  it('rejects non-object rule entries', () => {
    const result = validateCustomRulesFile([null, 'x']);
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('rejects missing id / category / message / explanation / languages', () => {
    expect(
      validateCustomRulesFile([
        {
          category: 'C',
          severity: 'High',
          matchType: 'regex',
          pattern: 'a',
          languages: ['typescript'],
          message: 'm',
          explanation: 'e',
        },
      ]).ok
    ).toBe(false);

    expect(
      validateCustomRulesFile([
        {
          id: 'A',
          severity: 'High',
          matchType: 'regex',
          pattern: 'a',
          languages: ['typescript'],
          message: 'm',
          explanation: 'e',
        },
      ]).ok
    ).toBe(false);

    expect(
      validateCustomRulesFile([
        {
          id: 'A',
          category: 'C',
          severity: 'High',
          matchType: 'nope',
          pattern: 'a',
          languages: ['typescript'],
          message: 'm',
          explanation: 'e',
        },
      ]).ok
    ).toBe(false);

    expect(
      validateCustomRulesFile([
        {
          id: 'A',
          category: 'C',
          severity: 'High',
          matchType: 'regex',
          pattern: 'a',
          languages: [1],
          message: 'm',
          explanation: 'e',
        },
      ]).ok
    ).toBe(false);

    expect(
      validateCustomRulesFile([
        {
          id: 'A',
          category: 'C',
          severity: 'High',
          matchType: 'regex',
          pattern: 'a',
          languages: ['typescript'],
          message: '',
          explanation: 'e',
        },
      ]).ok
    ).toBe(false);

    expect(
      validateCustomRulesFile([
        {
          id: 'A',
          category: 'C',
          severity: 'High',
          matchType: 'regex',
          pattern: 'a',
          languages: ['typescript'],
          message: 'm',
          explanation: '',
        },
      ]).ok
    ).toBe(false);
  });

  it('rejects invalid regex and incomplete ast rules', () => {
    expect(
      validateCustomRulesFile([
        {
          id: 'A',
          category: 'C',
          severity: 'High',
          matchType: 'regex',
          pattern: '(',
          languages: ['typescript'],
          message: 'm',
          explanation: 'e',
        },
      ]).ok
    ).toBe(false);

    expect(
      validateCustomRulesFile([
        {
          id: 'A',
          category: 'C',
          severity: 'High',
          matchType: 'ast',
          languages: ['typescript'],
          message: 'm',
          explanation: 'e',
        },
      ]).ok
    ).toBe(false);

    expect(
      validateCustomRulesFile([
        {
          id: 'A',
          category: 'C',
          severity: 'High',
          matchType: 'ast',
          astQuery: { name: 'eval' },
          languages: ['typescript'],
          message: 'm',
          explanation: 'e',
        },
      ]).ok
    ).toBe(false);
  });

  it('accepts a valid ast rule', () => {
    const result = validateCustomRulesFile([
      {
        id: 'AST-1',
        category: 'Custom',
        severity: 'Critical',
        matchType: 'ast',
        astQuery: { kind: 'CallExpression', name: 'eval' },
        languages: ['typescript'],
        message: 'm',
        explanation: 'e',
      },
    ]);
    expect(result.ok).toBe(true);
    expect(result.rules[0].astQuery?.kind).toBe('CallExpression');
  });
});
