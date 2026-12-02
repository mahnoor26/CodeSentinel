export type Severity = 'Critical' | 'High' | 'Medium' | 'Low' | 'Info';

export type MatchType = 'regex' | 'ast';

export type AstQueryKind =
  | 'CallExpression'
  | 'NewExpression'
  | 'BinaryExpression'
  | 'PropertyAssignment'
  | 'VariableDeclaration';

export interface AstQuery {
  kind: AstQueryKind;
  /** Callee / identifier name to match (supports simple dotted names like fs.readFile). */
  name?: string;
  /** Names matched as alternatives. */
  names?: string[];
  /** Binary operator for BinaryExpression (e.g. ===, ==). */
  operator?: string;
  /** Predicate tags interpreted by the AST matcher. */
  predicates?: string[];
}

export interface RiskRule {
  id: string;
  category: string;
  severity: Severity;
  matchType: MatchType;
  pattern?: string;
  astQuery?: AstQuery | null;
  languages: string[];
  message: string;
  explanation: string;
}

export interface TextRange {
  startLine: number;
  startChar: number;
  endLine: number;
  endChar: number;
}

export interface RiskMatch {
  ruleId: string;
  category: string;
  severity: Severity;
  range: TextRange;
  message: string;
  explanation: string;
  isAiSourced: boolean;
}

export interface ReportEntry {
  file: string;
  line: number;
  ruleId: string;
  category: string;
  severity: string;
  message: string;
}

export const SEVERITY_RANK: Record<Severity, number> = {
  Info: 0,
  Low: 1,
  Medium: 2,
  High: 3,
  Critical: 4,
};

export const JS_TS_LANGUAGES = [
  'typescript',
  'javascript',
  'typescriptreact',
  'javascriptreact',
] as const;
