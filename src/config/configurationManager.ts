import * as vscode from 'vscode';
import { BUILTIN_RULES } from '../rules/builtinRules';
import { filterEnabledRules, mergeRuleCatalog } from '../rules/ruleCatalog';
import { validateCustomRulesFile } from '../rules/schema';
import type { RiskRule, Severity } from '../rules/types';

export interface AiRiskSettings {
  enabled: boolean;
  minSeverity: Severity;
  disabledRules: string[];
  debounceMs: number;
  insertionThreshold: number;
}

const CONFIG_SECTION = 'aiRiskVisualizer';
const CUSTOM_RULES_FILE = '.ai-risk-rules.json';

export class ConfigurationManager implements vscode.Disposable {
  private customRules: RiskRule[] = [];
  private catalog: RiskRule[] = [...BUILTIN_RULES];
  private readonly disposables: vscode.Disposable[] = [];
  private onDidChangeEmitter = new vscode.EventEmitter<void>();

  readonly onDidChange = this.onDidChangeEmitter.event;

  constructor() {
    this.disposables.push(
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration(CONFIG_SECTION)) {
          this.onDidChangeEmitter.fire();
        }
      })
    );

    const watcher = vscode.workspace.createFileSystemWatcher(`**/${CUSTOM_RULES_FILE}`);
    watcher.onDidCreate(() => void this.reloadCustomRules());
    watcher.onDidChange(() => void this.reloadCustomRules());
    watcher.onDidDelete(() => {
      this.customRules = [];
      this.rebuildCatalog();
      this.onDidChangeEmitter.fire();
    });
    this.disposables.push(watcher);

    void this.reloadCustomRules();
  }

  getSettings(): AiRiskSettings {
    const cfg = vscode.workspace.getConfiguration(CONFIG_SECTION);
    return {
      enabled: cfg.get<boolean>('enabled', true),
      minSeverity: cfg.get<Severity>('minSeverity', 'Medium'),
      disabledRules: cfg.get<string[]>('disabledRules', []),
      debounceMs: cfg.get<number>('debounceMs', 300),
      insertionThreshold: cfg.get<number>('insertionThreshold', 40),
    };
  }

  getActiveRules(languageId: string): RiskRule[] {
    const { disabledRules } = this.getSettings();
    return filterEnabledRules(this.catalog, disabledRules, languageId);
  }

  getCatalog(): RiskRule[] {
    return this.catalog;
  }

  async reloadCustomRules(): Promise<void> {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || folders.length === 0) {
      this.customRules = [];
      this.rebuildCatalog();
      return;
    }

    const mergedCustom: RiskRule[] = [];
    for (const folder of folders) {
      const uri = vscode.Uri.joinPath(folder.uri, CUSTOM_RULES_FILE);
      try {
        const bytes = await vscode.workspace.fs.readFile(uri);
        const text = Buffer.from(bytes).toString('utf8');
        let payload: unknown;
        try {
          payload = JSON.parse(text) as unknown;
        } catch {
          void vscode.window.showErrorMessage(
            `AI Risk Visualizer: ${CUSTOM_RULES_FILE} in ${folder.name} is not valid JSON.`
          );
          continue;
        }
        const result = validateCustomRulesFile(payload);
        if (!result.ok) {
          void vscode.window.showErrorMessage(
            `AI Risk Visualizer: invalid ${CUSTOM_RULES_FILE} in ${folder.name}: ${result.errors.join('; ')}`
          );
          continue;
        }
        mergedCustom.push(...result.rules);
      } catch (err) {
        if (isFileNotFound(err)) {
          continue;
        }
        const message = err instanceof Error ? err.message : String(err);
        void vscode.window.showErrorMessage(
          `AI Risk Visualizer: failed to load ${CUSTOM_RULES_FILE}: ${message}`
        );
      }
    }

    this.customRules = mergedCustom;
    this.rebuildCatalog();
    this.onDidChangeEmitter.fire();
  }

  private rebuildCatalog(): void {
    this.catalog = mergeRuleCatalog(BUILTIN_RULES, this.customRules);
  }

  dispose(): void {
    this.onDidChangeEmitter.dispose();
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}

function isFileNotFound(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const code = (err as { code?: string }).code;
  return code === 'FileNotFound' || code === 'ENOENT';
}
