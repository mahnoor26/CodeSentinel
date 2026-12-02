import type { RiskMatch, RiskRule, TextRange } from '../rules/types';

export interface RegexMatchContext {
  text: string;
  /** Absolute start line (0-based) of `text` within the document. */
  baseLine: number;
  /** Absolute start character of the first line of `text` (usually 0 when scanning full lines). */
  baseChar: number;
  isAiSourced: boolean;
}

function offsetToPosition(
  text: string,
  offset: number,
  baseLine: number,
  baseChar: number
): { line: number; character: number } {
  let line = baseLine;
  let character = baseChar;
  for (let i = 0; i < offset && i < text.length; i++) {
    if (text[i] === '\n') {
      line += 1;
      character = 0;
    } else {
      character += 1;
    }
  }
  return { line, character };
}

export function matchRegexRule(
  rule: RiskRule,
  ctx: RegexMatchContext
): RiskMatch[] {
  if (!rule.pattern) {
    return [];
  }

  const matches: RiskMatch[] = [];
  let regex: RegExp;
  try {
    regex = new RegExp(rule.pattern, 'gi');
  } catch {
    return [];
  }

  let match: RegExpExecArray | null;
  // Cap iterations to avoid catastrophic backtracking hangs
  let iterations = 0;
  const maxIterations = 200;

  while ((match = regex.exec(ctx.text)) !== null) {
    iterations += 1;
    if (iterations > maxIterations) {
      break;
    }
    if (match[0].length === 0) {
      regex.lastIndex += 1;
      continue;
    }

    const start = offsetToPosition(ctx.text, match.index, ctx.baseLine, ctx.baseChar);
    const end = offsetToPosition(
      ctx.text,
      match.index + match[0].length,
      ctx.baseLine,
      ctx.baseChar
    );
    const range: TextRange = {
      startLine: start.line,
      startChar: start.character,
      endLine: end.line,
      endChar: end.character,
    };

    matches.push({
      ruleId: rule.id,
      category: rule.category,
      severity: rule.severity,
      range,
      message: rule.message,
      explanation: rule.explanation,
      isAiSourced: ctx.isAiSourced,
    });
  }

  return matches;
}
