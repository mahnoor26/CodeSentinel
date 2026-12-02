import * as vscode from 'vscode';
import type { RiskMatch, Severity } from '../rules/types';

const COLLECTION_NAME = 'aiRiskVisualizer';

export function severityToDiagnosticSeverity(severity: Severity): vscode.DiagnosticSeverity {
  switch (severity) {
    case 'Critical':
    case 'High':
      return vscode.DiagnosticSeverity.Error;
    case 'Medium':
      return vscode.DiagnosticSeverity.Warning;
    case 'Low':
      return vscode.DiagnosticSeverity.Information;
    case 'Info':
    default:
      return vscode.DiagnosticSeverity.Hint;
  }
}

export function matchToDiagnostic(match: RiskMatch): vscode.Diagnostic {
  const range = new vscode.Range(
    match.range.startLine,
    match.range.startChar,
    match.range.endLine,
    match.range.endChar
  );

  const diagnostic = new vscode.Diagnostic(
    range,
    `⚠ Verify this: ${match.message} (${match.ruleId})`,
    severityToDiagnosticSeverity(match.severity)
  );

  diagnostic.source = COLLECTION_NAME;
  diagnostic.code = match.ruleId;

  // Store rich hover payload for HoverProvider / CodeActions
  (diagnostic as vscode.Diagnostic & { riskMatch?: RiskMatch }).riskMatch = match;

  return diagnostic;
}

export class DiagnosticsProvider implements vscode.Disposable {
  private readonly collection: vscode.DiagnosticCollection;
  private readonly matchesByUri = new Map<string, RiskMatch[]>();

  constructor() {
    this.collection = vscode.languages.createDiagnosticCollection(COLLECTION_NAME);
  }

  setMatches(uri: vscode.Uri, matches: RiskMatch[]): void {
    this.matchesByUri.set(uri.toString(), matches);
    this.collection.set(
      uri,
      matches.map((m) => matchToDiagnostic(m))
    );
  }

  clear(uri: vscode.Uri): void {
    this.matchesByUri.delete(uri.toString());
    this.collection.delete(uri);
  }

  clearAll(): void {
    this.matchesByUri.clear();
    this.collection.clear();
  }

  getMatches(uri: vscode.Uri): RiskMatch[] {
    return this.matchesByUri.get(uri.toString()) ?? [];
  }

  getAllMatches(): Array<{ uri: vscode.Uri; matches: RiskMatch[] }> {
    const result: Array<{ uri: vscode.Uri; matches: RiskMatch[] }> = [];
    for (const [key, matches] of this.matchesByUri.entries()) {
      result.push({ uri: vscode.Uri.parse(key), matches });
    }
    return result;
  }

  dispose(): void {
    this.collection.dispose();
  }
}

export function createHoverProvider(
  diagnostics: DiagnosticsProvider
): vscode.HoverProvider {
  return {
    provideHover(document, position) {
      const matches = diagnostics.getMatches(document.uri);
      const hit = matches.find((m) => {
        const range = new vscode.Range(
          m.range.startLine,
          m.range.startChar,
          m.range.endLine,
          m.range.endChar
        );
        return range.contains(position);
      });
      if (!hit) {
        return undefined;
      }

      const md = new vscode.MarkdownString(undefined, true);
      md.appendMarkdown(`**⚠ ${hit.ruleId} — ${hit.severity}**\n\n`);
      md.appendMarkdown(`**Category:** ${hit.category}\n\n`);
      md.appendMarkdown(`${hit.message}\n\n`);
      md.appendMarkdown(`**Why this matters:** ${hit.explanation}`);
      if (hit.isAiSourced) {
        md.appendMarkdown(`\n\n_Tagged as likely AI-sourced insertion._`);
      }
      return new vscode.Hover(md);
    },
  };
}
