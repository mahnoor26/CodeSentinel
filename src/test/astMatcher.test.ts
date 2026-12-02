import { matchAstRule, tryParseSourceFile } from '../engine/astMatcher';
import type { RiskRule } from '../rules/types';

describe('astMatcher', () => {
  it('matches CallExpression by name (eval)', () => {
    const sourceFile = tryParseSourceFile('eval(foo);', 'a.ts');
    expect(sourceFile).toBeDefined();
    const rule: RiskRule = {
      id: 'EVAL-001',
      category: 'Unsafe Eval / Dynamic Execution',
      severity: 'Critical',
      matchType: 'ast',
      astQuery: { kind: 'CallExpression', name: 'eval' },
      languages: ['typescript'],
      message: 'eval',
      explanation: 'why',
    };
    const matches = matchAstRule(rule, {
      sourceFile: sourceFile!,
      baseLine: 2,
      isAiSourced: false,
    });
    expect(matches).toHaveLength(1);
    expect(matches[0].range.startLine).toBe(2);
  });

  it('matches dotted callee names', () => {
    const sourceFile = tryParseSourceFile('db.query("SELECT 1");', 'a.ts');
    const rule: RiskRule = {
      id: 'SQL-002',
      category: 'SQL / Injection',
      severity: 'Critical',
      matchType: 'ast',
      astQuery: {
        kind: 'CallExpression',
        names: ['query', 'exec'],
        predicates: ['sqlConcatOrTemplateArg'],
      },
      languages: ['typescript'],
      message: 'sql',
      explanation: 'why',
    };
    // static SQL literal without concat should not match predicate
    const staticMatches = matchAstRule(rule, {
      sourceFile: sourceFile!,
      baseLine: 0,
      isAiSourced: false,
    });
    expect(staticMatches).toHaveLength(0);

    const dynamic = tryParseSourceFile('db.query("SELECT " + id);', 'b.ts');
    const dynMatches = matchAstRule(rule, {
      sourceFile: dynamic!,
      baseLine: 0,
      isAiSourced: true,
    });
    expect(dynMatches.some((m) => m.ruleId === 'SQL-002')).toBe(true);
  });

  it('matches NewExpression Function with variable args', () => {
    const sourceFile = tryParseSourceFile('new Function("return " + x);', 'a.ts');
    const rule: RiskRule = {
      id: 'EVAL-002',
      category: 'Unsafe Eval / Dynamic Execution',
      severity: 'High',
      matchType: 'ast',
      astQuery: {
        kind: 'NewExpression',
        name: 'Function',
        predicates: ['constructedFromVariable'],
      },
      languages: ['typescript'],
      message: 'fn',
      explanation: 'why',
    };
    expect(
      matchAstRule(rule, { sourceFile: sourceFile!, baseLine: 0, isAiSourced: false })
    ).toHaveLength(1);

    const literalOnly = tryParseSourceFile('new Function("return 1");', 'c.ts');
    expect(
      matchAstRule(rule, { sourceFile: literalOnly!, baseLine: 0, isAiSourced: false })
    ).toHaveLength(0);
  });

  it('respects scan window offsets', () => {
    const code = 'eval(a);\nconst y = 1;\neval(b);';
    const sourceFile = tryParseSourceFile(code, 'a.ts');
    const rule: RiskRule = {
      id: 'EVAL-001',
      category: 'Unsafe Eval / Dynamic Execution',
      severity: 'Critical',
      matchType: 'ast',
      astQuery: { kind: 'CallExpression', name: 'eval' },
      languages: ['typescript'],
      message: 'eval',
      explanation: 'why',
    };
    const firstEvalEnd = code.indexOf(';') + 1;
    const matches = matchAstRule(rule, {
      sourceFile: sourceFile!,
      baseLine: 0,
      isAiSourced: false,
      scanStartOffset: 0,
      scanEndOffset: firstEvalEnd,
    });
    expect(matches).toHaveLength(1);
  });

  it('returns empty when astQuery missing', () => {
    const sourceFile = tryParseSourceFile('eval(1);', 'a.ts');
    const rule: RiskRule = {
      id: 'X',
      category: 'X',
      severity: 'Low',
      matchType: 'ast',
      languages: ['typescript'],
      message: 'm',
      explanation: 'e',
    };
    expect(
      matchAstRule(rule, { sourceFile: sourceFile!, baseLine: 0, isAiSourced: false })
    ).toEqual([]);
  });

  it('tryParseSourceFile picks script kind from extension', () => {
    expect(tryParseSourceFile('const x = 1;', 'a.ts')).toBeDefined();
    expect(tryParseSourceFile('const x = <div />;', 'a.tsx')).toBeDefined();
    expect(tryParseSourceFile('const x = <div />;', 'a.jsx')).toBeDefined();
    expect(tryParseSourceFile('const x = 1;', 'a.js')).toBeDefined();
  });
});
