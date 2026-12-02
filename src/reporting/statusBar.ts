import * as vscode from 'vscode';
import { countCriticalAndHigh } from '../engine/riskScorer';
import type { DiagnosticsProvider } from '../diagnostics/diagnosticsProvider';

export class RiskStatusBar implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem;

  constructor(private readonly diagnostics: DiagnosticsProvider) {
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    this.item.command = 'workbench.actions.view.problems';
    this.item.tooltip = 'AI Risk Visualizer: Critical + High issues in the active file';
    this.item.show();
  }

  refresh(activeUri?: vscode.Uri): void {
    if (!activeUri) {
      this.item.text = '$(warning) 0 risks';
      return;
    }
    const matches = this.diagnostics.getMatches(activeUri);
    const n = countCriticalAndHigh(matches);
    this.item.text = n === 0 ? '$(warning) 0 risks' : `$(warning) ${n} risk${n === 1 ? '' : 's'}`;
  }

  dispose(): void {
    this.item.dispose();
  }
}
