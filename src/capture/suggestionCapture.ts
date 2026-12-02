import * as vscode from 'vscode';
import { runScanAsync } from '../engine/detectionEngine';
import type { ConfigurationManager } from '../config/configurationManager';
import type { DiagnosticsProvider } from '../diagnostics/diagnosticsProvider';
import type { RiskStatusBar } from '../reporting/statusBar';
import { debounce } from '../util/debounce';

const SUPPORTED = new Set([
  'javascript',
  'typescript',
  'javascriptreact',
  'typescriptreact',
]);

const LARGE_FILE_LINES = 2000;

interface PendingScan {
  document: vscode.TextDocument;
  startLine: number;
  endLine: number;
  isAiSourced: boolean;
  fullFile: boolean;
}

export class SuggestionCapture implements vscode.Disposable {
  private readonly disposables: vscode.Disposable[] = [];
  private debouncedScan: ReturnType<typeof debounce<(p: PendingScan) => void>>;
  private pending = new Map<string, PendingScan>();
  private recentAiAcceptance = false;

  constructor(
    private readonly config: ConfigurationManager,
    private readonly diagnostics: DiagnosticsProvider,
    private readonly statusBar: RiskStatusBar
  ) {
    const initialMs = this.config.getSettings().debounceMs;
    this.debouncedScan = debounce((p: PendingScan) => this.executeScan(p), initialMs);

    this.disposables.push(
      vscode.workspace.onDidChangeTextDocument((e) => this.onDidChangeTextDocument(e)),
      vscode.workspace.onDidOpenTextDocument((doc) => this.onDidOpen(doc)),
      vscode.window.onDidChangeActiveTextEditor((editor) => {
        this.statusBar.refresh(editor?.document.uri);
      }),
      this.config.onDidChange(() => {
        void this.rescanOpenDocuments();
      }),
      // Soft Copilot hook: callers/tests can mark the next insertion as AI-sourced
      vscode.commands.registerCommand('aiRiskVisualizer._markAiAcceptance', () => {
        this.recentAiAcceptance = true;
      })
    );

    for (const editor of vscode.window.visibleTextEditors) {
      this.queueFullScan(editor.document, false);
    }
  }

  updateDebounce(ms: number): void {
    this.debouncedScan.cancel();
    this.debouncedScan = debounce((p: PendingScan) => this.executeScan(p), ms);
  }

  rescanOpenDocuments(): void {
    const settings = this.config.getSettings();
    this.updateDebounce(settings.debounceMs);

    if (!settings.enabled) {
      this.diagnostics.clearAll();
      this.statusBar.refresh(vscode.window.activeTextEditor?.document.uri);
      return;
    }

    for (const doc of vscode.workspace.textDocuments) {
      if (doc.uri.scheme === 'file' || doc.uri.scheme === 'untitled') {
        this.queueFullScan(doc, false);
      }
    }
  }

  private onDidOpen(document: vscode.TextDocument): void {
    if (!SUPPORTED.has(document.languageId)) {
      return;
    }
    if (document.lineCount > LARGE_FILE_LINES) {
      setImmediate(() => this.queueFullScan(document, false));
    } else {
      this.queueFullScan(document, false);
    }
  }

  private onDidChangeTextDocument(event: vscode.TextDocumentChangeEvent): void {
    const document = event.document;
    if (!SUPPORTED.has(document.languageId)) {
      return;
    }

    const settings = this.config.getSettings();
    if (!settings.enabled) {
      return;
    }

    this.updateDebounce(settings.debounceMs);

    let insertedChars = 0;
    let startLine = Number.POSITIVE_INFINITY;
    let endLine = 0;

    for (const change of event.contentChanges) {
      insertedChars += change.text.length;
      startLine = Math.min(startLine, change.range.start.line);
      const extraLines = change.text.split(/\r?\n/).length - 1;
      endLine = Math.max(endLine, change.range.start.line + extraLines);
    }

    if (!Number.isFinite(startLine)) {
      return;
    }

    const isAiSourced =
      this.recentAiAcceptance || insertedChars >= settings.insertionThreshold;
    if (this.recentAiAcceptance) {
      this.recentAiAcceptance = false;
    }

    if (event.contentChanges.length === 0) {
      return;
    }

    const key = document.uri.toString();
    const existing = this.pending.get(key);
    const pending: PendingScan = {
      document,
      startLine: existing ? Math.min(existing.startLine, startLine) : startLine,
      endLine: existing ? Math.max(existing.endLine, endLine) : endLine,
      isAiSourced: (existing?.isAiSourced ?? false) || isAiSourced,
      // Small edits: full rescan so cleared risks disappear; large inserts: windowed then merge
      fullFile: insertedChars < settings.insertionThreshold,
    };

    this.pending.set(key, pending);
    this.debouncedScan(pending);
  }

  private queueFullScan(document: vscode.TextDocument, isAiSourced: boolean): void {
    if (!SUPPORTED.has(document.languageId)) {
      return;
    }
    const settings = this.config.getSettings();
    if (!settings.enabled) {
      return;
    }
    this.updateDebounce(settings.debounceMs);
    const pending: PendingScan = {
      document,
      startLine: 0,
      endLine: Math.max(0, document.lineCount - 1),
      isAiSourced,
      fullFile: true,
    };
    this.pending.set(document.uri.toString(), pending);
    this.debouncedScan(pending);
  }

  private executeScan(pending: PendingScan): void {
    const { document } = pending;
    this.pending.delete(document.uri.toString());

    const settings = this.config.getSettings();
    if (!settings.enabled) {
      return;
    }

    const rules = this.config.getActiveRules(document.languageId);

    runScanAsync(
      {
        documentText: document.getText(),
        languageId: document.languageId,
        fileName: document.fileName,
        rules,
        minSeverity: settings.minSeverity,
        isAiSourced: pending.isAiSourced,
        changeStartLine: pending.fullFile ? undefined : pending.startLine,
        changeEndLine: pending.fullFile ? undefined : pending.endLine,
      },
      (result) => {
        if (!pending.fullFile) {
          const context = 15;
          const winStart = Math.max(0, pending.startLine - context);
          const winEnd = pending.endLine + context;
          const previous = this.diagnostics
            .getMatches(document.uri)
            .filter((m) => m.range.startLine < winStart || m.range.startLine > winEnd);
          this.diagnostics.setMatches(document.uri, [...previous, ...result.matches]);
        } else {
          this.diagnostics.setMatches(document.uri, result.matches);
        }

        if (result.errors.length > 0) {
          console.warn('[aiRiskVisualizer]', result.errors.join('; '));
        }

        this.statusBar.refresh(vscode.window.activeTextEditor?.document.uri);
      }
    );
  }

  dispose(): void {
    this.debouncedScan.cancel();
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
