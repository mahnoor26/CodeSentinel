import * as vscode from 'vscode';
import { SuggestionCapture } from './capture/suggestionCapture';
import { ConfigurationManager } from './config/configurationManager';
import {
  createHoverProvider,
  DiagnosticsProvider,
} from './diagnostics/diagnosticsProvider';
import { exportReport } from './reporting/reportExporter';
import { RiskStatusBar } from './reporting/statusBar';
import { RiskCodeActionProvider } from './suppressions/codeActions';

const HOVER_SELECTOR = [
  { language: 'javascript' },
  { language: 'typescript' },
  { language: 'javascriptreact' },
  { language: 'typescriptreact' },
];

export function activate(context: vscode.ExtensionContext): void {
  const config = new ConfigurationManager();
  const diagnostics = new DiagnosticsProvider();
  const statusBar = new RiskStatusBar(diagnostics);
  const capture = new SuggestionCapture(config, diagnostics, statusBar);

  context.subscriptions.push(
    config,
    diagnostics,
    statusBar,
    capture,
    vscode.languages.registerHoverProvider(HOVER_SELECTOR, createHoverProvider(diagnostics)),
    vscode.languages.registerCodeActionsProvider(
      HOVER_SELECTOR,
      new RiskCodeActionProvider(diagnostics),
      { providedCodeActionKinds: RiskCodeActionProvider.providedCodeActionKinds }
    ),
    vscode.commands.registerCommand('aiRiskVisualizer.openSettings', async () => {
      await vscode.commands.executeCommand(
        'workbench.action.openSettings',
        'aiRiskVisualizer'
      );
    }),
    vscode.commands.registerCommand('aiRiskVisualizer.exportReport', async () => {
      await exportReport(diagnostics);
    }),
    vscode.commands.registerCommand('aiRiskVisualizer.rescanWorkspace', () => {
      capture.rescanOpenDocuments();
      void vscode.window.showInformationMessage('AI Risk Visualizer: rescan queued for open documents.');
    })
  );

  statusBar.refresh(vscode.window.activeTextEditor?.document.uri);
}

export function deactivate(): void {
  // Disposables cleaned up via context.subscriptions
}
