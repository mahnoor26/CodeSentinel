import * as ts from 'typescript';
import type { AstQuery, RiskMatch, RiskRule, TextRange } from '../rules/types';

export interface AstMatchContext {
  sourceFile: ts.SourceFile;
  /** Absolute 0-based start line of the sourceFile content within the document. */
  baseLine: number;
  isAiSourced: boolean;
  /** Optional absolute start/end offsets within sourceFile.text to limit matches. */
  scanStartOffset?: number;
  scanEndOffset?: number;
}

function getCalleeName(node: ts.CallExpression | ts.NewExpression): string | undefined {
  const expr = node.expression;
  if (ts.isIdentifier(expr)) {
    return expr.text;
  }
  if (ts.isPropertyAccessExpression(expr)) {
    const parts: string[] = [];
    let current: ts.Expression = expr;
    while (ts.isPropertyAccessExpression(current)) {
      parts.unshift(current.name.text);
      current = current.expression;
    }
    if (ts.isIdentifier(current)) {
      parts.unshift(current.text);
    }
    return parts.join('.');
  }
  return undefined;
}

function nameMatches(query: AstQuery, actual?: string): boolean {
  if (!actual) {
    return false;
  }
  const candidates = [
    ...(query.name ? [query.name] : []),
    ...(query.names ?? []),
  ].map((n) => n.toLowerCase());

  if (candidates.length === 0) {
    return true;
  }

  const lower = actual.toLowerCase();
  const short = lower.includes('.') ? lower.split('.').pop()! : lower;
  return candidates.some((c) => c === lower || c === short || lower.endsWith('.' + c));
}

function isStringConcatOrTemplate(node: ts.Expression): boolean {
  if (ts.isTemplateExpression(node)) {
    return true;
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    return true;
  }
  return false;
}

function argLooksDynamic(arg: ts.Expression): boolean {
  if (isStringConcatOrTemplate(arg)) {
    return true;
  }
  if (ts.isIdentifier(arg)) {
    return true;
  }
  return false;
}

function predicatesPass(
  query: AstQuery,
  node: ts.Node
): boolean {
  const preds = query.predicates ?? [];
  if (preds.length === 0) {
    return true;
  }

  for (const pred of preds) {
    if (pred === 'sqlConcatOrTemplateArg') {
      if (!ts.isCallExpression(node) || node.arguments.length === 0) {
        return false;
      }
      const first = node.arguments[0];
      if (!argLooksDynamic(first) && !ts.isStringLiteral(first) && !ts.isNoSubstitutionTemplateLiteral(first)) {
        return false;
      }
      // Prefer dynamic/concat; still flag string literals that look like SQL when concatenated upstream
      if (!argLooksDynamic(first)) {
        // literal-only SQL string without concat — weaker signal; skip unless template/concat
        if (ts.isStringLiteral(first) || ts.isNoSubstitutionTemplateLiteral(first)) {
          const text = first.text.toUpperCase();
          if (!/\b(SELECT|INSERT|UPDATE|DELETE)\b/.test(text)) {
            return false;
          }
          // static SQL without interpolation is lower risk — skip
          return false;
        }
      }
    } else if (pred === 'constructedFromVariable') {
      if (!ts.isNewExpression(node) || node.arguments === undefined || node.arguments.length === 0) {
        return false;
      }
      const hasNonLiteral = node.arguments.some(
        (a) =>
          !ts.isStringLiteral(a) &&
          !ts.isNoSubstitutionTemplateLiteral(a) &&
          !ts.isNumericLiteral(a)
      );
      if (!hasNonLiteral) {
        return false;
      }
    }
  }
  return true;
}

function toRange(sourceFile: ts.SourceFile, node: ts.Node, baseLine: number): TextRange {
  const start = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
  const end = sourceFile.getLineAndCharacterOfPosition(node.getEnd());
  return {
    startLine: baseLine + start.line,
    startChar: start.character,
    endLine: baseLine + end.line,
    endChar: end.character,
  };
}

function withinScanWindow(
  node: ts.Node,
  ctx: AstMatchContext
): boolean {
  if (ctx.scanStartOffset === undefined || ctx.scanEndOffset === undefined) {
    return true;
  }
  const start = node.getStart(ctx.sourceFile);
  const end = node.getEnd();
  // Overlap with scan window
  return end >= ctx.scanStartOffset && start <= ctx.scanEndOffset;
}

export function matchAstRule(rule: RiskRule, ctx: AstMatchContext): RiskMatch[] {
  const query = rule.astQuery;
  if (!query) {
    return [];
  }

  const matches: RiskMatch[] = [];

  const visit = (node: ts.Node) => {
    if (!withinScanWindow(node, ctx)) {
      ts.forEachChild(node, visit);
      return;
    }

    let hit = false;

    if (query.kind === 'CallExpression' && ts.isCallExpression(node)) {
      const name = getCalleeName(node);
      if (nameMatches(query, name) && predicatesPass(query, node)) {
        hit = true;
      }
    } else if (query.kind === 'NewExpression' && ts.isNewExpression(node)) {
      const name = getCalleeName(node);
      if (nameMatches(query, name) && predicatesPass(query, node)) {
        hit = true;
      }
    } else if (query.kind === 'BinaryExpression' && ts.isBinaryExpression(node)) {
      if (query.operator) {
        const op = node.operatorToken.getText(ctx.sourceFile);
        if (op === query.operator && predicatesPass(query, node)) {
          hit = true;
        }
      }
    } else if (
      query.kind === 'PropertyAssignment' &&
      (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node))
    ) {
      hit = predicatesPass(query, node);
    } else if (query.kind === 'VariableDeclaration' && ts.isVariableDeclaration(node)) {
      hit = predicatesPass(query, node);
    }

    if (hit) {
      matches.push({
        ruleId: rule.id,
        category: rule.category,
        severity: rule.severity,
        range: toRange(ctx.sourceFile, node, ctx.baseLine),
        message: rule.message,
        explanation: rule.explanation,
        isAiSourced: ctx.isAiSourced,
      });
    }

    ts.forEachChild(node, visit);
  };

  visit(ctx.sourceFile);
  return matches;
}

export function tryParseSourceFile(
  code: string,
  fileName = 'snippet.tsx'
): ts.SourceFile | undefined {
  try {
    const kind = fileName.endsWith('.ts')
      ? ts.ScriptKind.TS
      : fileName.endsWith('.tsx')
        ? ts.ScriptKind.TSX
        : fileName.endsWith('.jsx')
          ? ts.ScriptKind.JSX
          : ts.ScriptKind.JS;

    return ts.createSourceFile(fileName, code, ts.ScriptTarget.Latest, true, kind);
  } catch {
    return undefined;
  }
}
