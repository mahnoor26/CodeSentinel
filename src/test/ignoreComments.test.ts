import { applySuppressions, parseSuppressions } from '../suppressions/ignoreComments';
import type { RiskMatch } from '../rules/types';

function m(line: number, ruleId: string): RiskMatch {
  return {
    ruleId,
    category: 'Test',
    severity: 'High',
    range: { startLine: line, startChar: 0, endLine: line, endChar: 10 },
    message: 'm',
    explanation: 'e',
    isAiSourced: false,
  };
}

describe('ignoreComments', () => {
  it('parses ignore-line for a specific rule', () => {
    const text = 'const x = 1; // ai-risk-ignore-line SQL-001\n';
    const sup = parseSuppressions(text);
    expect(sup.lines.get(0)).toEqual(new Set(['SQL-001']));
  });

  it('parses ignore-next-line', () => {
    const text = '// ai-risk-ignore-next-line EVAL-001\neval(x);\n';
    const sup = parseSuppressions(text);
    expect(sup.lines.get(1)).toEqual(new Set(['EVAL-001']));
  });

  it('parses file-level ignore', () => {
    const text = '// ai-risk-ignore-file NET-001\nfetch(req.body.url);\n';
    const sup = parseSuppressions(text);
    expect(sup.file).toEqual(new Set(['NET-001']));
  });

  it('applies suppressions to matches', () => {
    const text = '// ai-risk-ignore-next-line SQL-001\nconst q = `SELECT ${id}`;\n';
    const matches = [m(1, 'SQL-001'), m(1, 'AUTH-001')];
    const filtered = applySuppressions(matches, text);
    expect(filtered.map((x) => x.ruleId)).toEqual(['AUTH-001']);
  });

  it('ignore without id suppresses all rules on that line', () => {
    const text = 'bad(); // ai-risk-ignore-line\n';
    const filtered = applySuppressions([m(0, 'EVAL-001'), m(0, 'SQL-001')], text);
    expect(filtered).toHaveLength(0);
  });
});
