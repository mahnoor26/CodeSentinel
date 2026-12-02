import { scanDocument } from '../engine/detectionEngine';
import { BUILTIN_RULES } from '../rules/builtinRules';
import { filterEnabledRules } from '../rules/ruleCatalog';

function scan(code: string, fileName = 'sample.ts') {
  const rules = filterEnabledRules(BUILTIN_RULES, [], 'typescript');
  return scanDocument({
    documentText: code,
    languageId: 'typescript',
    fileName,
    rules,
    minSeverity: 'Medium',
    isAiSourced: true,
  });
}

describe('detectionEngine fixtures (Section 3 examples)', () => {
  it('does not flag relative module imports as path traversal (FS-002)', () => {
    const code = "import FormFeedback from '../forms/FormFeedback';\n";
    const result = scan(code);
    expect(result.matches.some((m) => m.ruleId === 'FS-002')).toBe(false);
  });

  it('flags path.join with user input (FS-002)', () => {
    const code = 'const p = path.join(base, req.query.file);\n';
    const result = scan(code);
    expect(result.matches.some((m) => m.ruleId === 'FS-002')).toBe(true);
  });

  it('flags SQL template interpolation (SQL-001)', () => {
    const code = 'const q = `SELECT * FROM users WHERE id=${id}`;';
    const result = scan(code);
    expect(result.matches.some((m) => m.ruleId === 'SQL-001')).toBe(true);
  });

  it('does not start SQL-001 at import "from" when a later template has ${}', () => {
    const code = [
      "import { Link } from 'react-router-dom';",
      'const q = `SELECT * FROM users WHERE id=${id}`;',
    ].join('\n');
    const result = scan(code);
    const sql = result.matches.filter((m) => m.ruleId === 'SQL-001');
    expect(sql.length).toBeGreaterThan(0);
    // Match must start on the SQL line, not on the import's "from"
    expect(sql.every((m) => m.range.startLine >= 1)).toBe(true);
  });

  it('does not start SQL-001 at import "from" when a later template has ${}', () => {
    const code = [
      "import { Link } from 'react-router-dom';",
      'const q = `SELECT * FROM users WHERE id=${id}`;',
    ].join('\n');
    const result = scan(code);
    const sql = result.matches.filter((m) => m.ruleId === 'SQL-001');
    expect(sql.length).toBeGreaterThan(0);
    // Match must start on the SQL line, not on the import's "from"
    expect(sql.every((m) => m.range.startLine >= 1)).toBe(true);
  });

  it('flags eval (EVAL-001)', () => {
    const code = 'const x = eval(userExpression);';
    const result = scan(code);
    expect(result.matches.some((m) => m.ruleId === 'EVAL-001')).toBe(true);
  });

  it('flags new Function from variable (EVAL-002)', () => {
    const code = 'const f = new Function("return " + expr);';
    const result = scan(code);
    expect(result.matches.some((m) => m.ruleId === 'EVAL-002')).toBe(true);
  });

  it('flags hardcoded API key (SEC-001)', () => {
    const code = 'const apiKey = "sk-abc123456789012345678901234567";';
    const result = scan(code);
    expect(result.matches.some((m) => m.ruleId === 'SEC-001')).toBe(true);
  });

  it('flags rejectUnauthorized false (NET-002)', () => {
    const code = 'const agent = { rejectUnauthorized: false };';
    const result = scan(code);
    expect(result.matches.some((m) => m.ruleId === 'NET-002')).toBe(true);
  });

  it('flags weak hash (CRYPTO-001)', () => {
    const code = 'crypto.createHash("md5").update(password);';
    const result = scan(code);
    expect(result.matches.some((m) => m.ruleId === 'CRYPTO-001')).toBe(true);
  });

  it('flags client-supplied admin flag (AUTH-004)', () => {
    const code = 'if (req.body.isAdmin) { grant(); }';
    const result = scan(code);
    expect(result.matches.some((m) => m.ruleId === 'AUTH-004')).toBe(true);
  });

  it('flags NoSQL injection (SQL-003)', () => {
    const code = 'User.find(req.body);';
    const result = scan(code);
    expect(result.matches.some((m) => m.ruleId === 'SQL-003')).toBe(true);
  });

  it('does not crash on syntax errors and still runs regex (NFR-8)', () => {
    const code = 'const apiKey = "sk-abc123456789012345678901234567";\nfunction (';
    const result = scan(code);
    expect(result.matches.some((m) => m.ruleId === 'SEC-001')).toBe(true);
  });

  it('respects ignore comments', () => {
    const code = [
      '// ai-risk-ignore-next-line EVAL-001',
      'eval(userExpression);',
    ].join('\n');
    const result = scan(code);
    expect(result.matches.some((m) => m.ruleId === 'EVAL-001')).toBe(false);
  });

  it('filters below minSeverity', () => {
    const rules = filterEnabledRules(BUILTIN_RULES, [], 'typescript');
    const result = scanDocument({
      documentText: 'JSON.parse(req.body);',
      languageId: 'typescript',
      fileName: 'a.ts',
      rules,
      minSeverity: 'High',
      isAiSourced: false,
    });
    expect(result.matches.some((m) => m.ruleId === 'DES-001')).toBe(false);
  });

  it('scans a change window with context lines', () => {
    const lines = Array.from({ length: 40 }, (_, i) => `const n${i} = ${i};`);
    lines[20] = 'eval(userExpression);';
    const result = scanDocument({
      documentText: lines.join('\n'),
      languageId: 'typescript',
      fileName: 'w.ts',
      rules: filterEnabledRules(BUILTIN_RULES, [], 'typescript'),
      minSeverity: 'Medium',
      isAiSourced: false,
      changeStartLine: 20,
      changeEndLine: 20,
      contextLines: 5,
    });
    expect(result.matches.some((m) => m.ruleId === 'EVAL-001')).toBe(true);
  });

  it('isolates failing rules (NFR-7)', () => {
    const result = scanDocument({
      documentText: 'eval(x);',
      languageId: 'typescript',
      fileName: 'a.ts',
      minSeverity: 'Medium',
      isAiSourced: false,
      rules: [
        {
          id: 'EVAL-001',
          category: 'Unsafe Eval / Dynamic Execution',
          severity: 'Critical',
          matchType: 'ast',
          astQuery: { kind: 'CallExpression', name: 'eval' },
          languages: ['typescript'],
          message: 'eval',
          explanation: 'why',
        },
        {
          id: 'THROW',
          category: 'X',
          severity: 'High',
          matchType: 'regex',
          get pattern(): string {
            throw new Error('boom');
          },
          languages: ['typescript'],
          message: 'm',
          explanation: 'e',
        },
      ],
    });
    expect(result.errors.some((e) => e.includes('THROW'))).toBe(true);
    expect(result.matches.some((m) => m.ruleId === 'EVAL-001')).toBe(true);
  });

  it('runScanAsync completes', (done) => {
    const { runScanAsync } = require('../engine/detectionEngine') as typeof import('../engine/detectionEngine');
    runScanAsync(
      {
        documentText: 'eval(x);',
        languageId: 'typescript',
        fileName: 'a.ts',
        rules: filterEnabledRules(BUILTIN_RULES, [], 'typescript'),
        minSeverity: 'Medium',
        isAiSourced: false,
      },
      (result) => {
        expect(result.matches.some((m) => m.ruleId === 'EVAL-001')).toBe(true);
        done();
      }
    );
  });
});

