import { validateCustomRulesFile } from '../rules/schema';

describe('validateCustomRulesFile', () => {
  it('accepts a valid rules array', () => {
    const result = validateCustomRulesFile([
      {
        id: 'CUSTOM-001',
        category: 'Custom',
        severity: 'High',
        matchType: 'regex',
        pattern: 'deprecatedAuth\\(',
        languages: ['typescript'],
        message: 'Deprecated auth helper',
        explanation: 'Use the new auth module.',
      },
    ]);
    expect(result.ok).toBe(true);
    expect(result.rules).toHaveLength(1);
  });

  it('accepts { rules: [...] } envelope', () => {
    const result = validateCustomRulesFile({
      rules: [
        {
          id: 'CUSTOM-002',
          category: 'Custom',
          severity: 'Medium',
          matchType: 'regex',
          pattern: 'foo',
          languages: ['javascript'],
          message: 'm',
          explanation: 'e',
        },
      ],
    });
    expect(result.ok).toBe(true);
  });

  it('rejects invalid severity and missing pattern', () => {
    const result = validateCustomRulesFile([
      {
        id: 'BAD',
        category: 'X',
        severity: 'Ultra',
        matchType: 'regex',
        languages: ['typescript'],
        message: 'm',
        explanation: 'e',
      },
    ]);
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('rejects invalid top-level shape', () => {
    const result = validateCustomRulesFile({ nope: true });
    expect(result.ok).toBe(false);
  });
});
