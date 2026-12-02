import * as vscode from 'vscode';
import type { DiagnosticsProvider } from '../diagnostics/diagnosticsProvider';
import type { RiskMatch } from '../rules/types';

export class RiskCodeActionProvider implements vscode.CodeActionProvider {
  static readonly providedCodeActionKinds = [vscode.CodeActionKind.QuickFix];

  constructor(private readonly diagnostics: DiagnosticsProvider) {}

  provideCodeActions(
    document: vscode.TextDocument,
    range: vscode.Range | vscode.Selection
  ): vscode.CodeAction[] {
    const matches = this.diagnostics.getMatches(document.uri);
    const overlapping = matches.filter((m) => {
      const r = new vscode.Range(
        m.range.startLine,
        m.range.startChar,
        m.range.endLine,
        m.range.endChar
      );
      return r.intersection(range) !== undefined || r.contains(range.start);
    });

    const actions: vscode.CodeAction[] = [];
    for (const match of overlapping) {
      actions.push(this.suppressLineAction(document, match));
      actions.push(this.suppressFileAction(document, match));
    }
    return actions;
  }

  private suppressLineAction(
    document: vscode.TextDocument,
    match: RiskMatch
  ): vscode.CodeAction {
    const action = new vscode.CodeAction(
      `Suppress ${match.ruleId} on this line`,
      vscode.CodeActionKind.QuickFix
    );
    action.isPreferred = true;
    const edit = new vscode.WorkspaceEdit();
    const line = match.range.startLine;
    const indent = document.lineAt(line).text.match(/^\s*/)?.[0] ?? '';
    edit.insert(
      document.uri,
      new vscode.Position(line, 0),
      `${indent}// ai-risk-ignore-next-line ${match.ruleId}\n`
    );
    // Actually ignore-next-line should be on previous line; inserting at line start puts comment before the code on a new line above when we insert at character 0 of the flagged line — that becomes "ignore-next-line" targeting the next line after the comment, which is correct if we insert a full line before.
    action.edit = edit;
    return action;
  }

  private suppressFileAction(
    document: vscode.TextDocument,
    match: RiskMatch
  ): vscode.CodeAction {
    const action = new vscode.CodeAction(
      `Suppress ${match.ruleId} in this file`,
      vscode.CodeActionKind.QuickFix
    );
    const edit = new vscode.WorkspaceEdit();
    edit.insert(
      document.uri,
      new vscode.Position(0, 0),
      `// ai-risk-ignore-file ${match.ruleId}\n`
    );
    action.edit = edit;
    return action;
  }
}
