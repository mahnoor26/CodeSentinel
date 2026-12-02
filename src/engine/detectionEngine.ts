import { matchAstRule, tryParseSourceFile } from './astMatcher';
import { matchRegexRule } from './regexMatcher';
import { dedupeMatches, filterByMinSeverity, sortBySeverityThenLocation } from './riskScorer';
import { applySuppressions } from '../suppressions/ignoreComments';
import type { RiskMatch, RiskRule, Severity } from '../rules/types';

export interface ScanRequest {
  documentText: string;
  languageId: string;
  fileName: string;
  rules: RiskRule[];
  minSeverity: Severity;
  isAiSourced: boolean;
  /** 0-based inclusive start line of the changed region; omit for full-file scan. */
  changeStartLine?: number;
  /** 0-based inclusive end line of the changed region; omit for full-file scan. */
  changeEndLine?: number;
  contextLines?: number;
}

export interface ScanResult {
  matches: RiskMatch[];
  usedAst: boolean;
  errors: string[];
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function scriptFileName(languageId: string, fileName: string): string {
  if (fileName.match(/\.(tsx?|jsx?)$/i)) {
    return fileName;
  }
  switch (languageId) {
    case 'typescriptreact':
      return 'snippet.tsx';
    case 'javascriptreact':
      return 'snippet.jsx';
    case 'typescript':
      return 'snippet.ts';
    default:
      return 'snippet.js';
  }
}

/**
 * Run regex + AST detection over a document (or a window around a change).
 * Failures in individual rules are isolated (NFR-7). AST parse failure falls back to regex (NFR-8).
 */
export function scanDocument(request: ScanRequest): ScanResult {
  const errors: string[] = [];
  const contextLines = request.contextLines ?? 15;
  const lines = request.documentText.split(/\r?\n/);
  const lastLine = Math.max(0, lines.length - 1);

  const fullScan =
    request.changeStartLine === undefined || request.changeEndLine === undefined;

  const windowStart = fullScan
    ? 0
    : clamp((request.changeStartLine as number) - contextLines, 0, lastLine);
  const windowEnd = fullScan
    ? lastLine
    : clamp((request.changeEndLine as number) + contextLines, 0, lastLine);

  const windowText = lines.slice(windowStart, windowEnd + 1).join('\n');
  const supportsAst = ['typescript', 'javascript', 'typescriptreact', 'javascriptreact'].includes(
    request.languageId
  );

  let sourceFile = supportsAst
    ? tryParseSourceFile(windowText, scriptFileName(request.languageId, request.fileName))
    : undefined;

  // Treat presence of parse diagnostics as soft failure → still try AST but allow regex fallback emphasis
  const usedAst = Boolean(sourceFile);

  const collected: RiskMatch[] = [];

  for (const rule of request.rules) {
    try {
      if (rule.matchType === 'regex' || !usedAst) {
        if (rule.matchType === 'ast' && !rule.pattern) {
          // AST-only rule with no parse — skip
          if (!usedAst) {
            continue;
          }
        }
        if (rule.pattern) {
          const regexMatches = matchRegexRule(rule, {
            text: windowText,
            baseLine: windowStart,
            baseChar: 0,
            isAiSourced: request.isAiSourced,
          });
          collected.push(...regexMatches);
        }
      }

      if (rule.matchType === 'ast' && usedAst && sourceFile) {
        const astMatches = matchAstRule(rule, {
          sourceFile,
          baseLine: windowStart,
          isAiSourced: request.isAiSourced,
        });
        collected.push(...astMatches);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push(`Rule ${rule.id} failed: ${message}`);
    }
  }

  let matches = dedupeMatches(collected);
  matches = applySuppressions(matches, request.documentText);
  matches = filterByMinSeverity(matches, request.minSeverity);
  matches = sortBySeverityThenLocation(matches);

  return { matches, usedAst, errors };
}

/**
 * Schedule work off the hot path (FR-8).
 */
export function runScanAsync(
  request: ScanRequest,
  onComplete: (result: ScanResult) => void
): void {
  setImmediate(() => {
    try {
      onComplete(scanDocument(request));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      onComplete({ matches: [], usedAst: false, errors: [message] });
    }
  });
}
