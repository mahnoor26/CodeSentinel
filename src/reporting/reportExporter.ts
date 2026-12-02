import * as vscode from 'vscode';
import { SEVERITY_RANK, type ReportEntry, type Severity } from '../rules/types';
import type { DiagnosticsProvider } from '../diagnostics/diagnosticsProvider';

const SEVERITY_ORDER: Severity[] = ['Critical', 'High', 'Medium', 'Low', 'Info'];

export function collectReportEntries(
  diagnostics: DiagnosticsProvider
): ReportEntry[] {
  const entries: ReportEntry[] = [];

  for (const { uri, matches } of diagnostics.getAllMatches()) {
    const file = vscode.workspace.asRelativePath(uri, false);
    for (const match of matches) {
      entries.push({
        file,
        line: match.range.startLine + 1,
        ruleId: match.ruleId,
        category: match.category,
        severity: match.severity,
        message: match.message,
      });
    }
  }

  entries.sort((a, b) => {
    const sev =
      SEVERITY_RANK[b.severity as Severity] - SEVERITY_RANK[a.severity as Severity];
    if (sev !== 0) {
      return sev;
    }
    const fileCmp = a.file.localeCompare(b.file);
    if (fileCmp !== 0) {
      return fileCmp;
    }
    return a.line - b.line;
  });

  return entries;
}

export function formatReportMarkdown(entries: ReportEntry[]): string {
  const byCategory = new Map<string, number>();
  for (const e of entries) {
    byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + 1);
  }

  const lines: string[] = [
    '# AI Code Risk Visualizer Report',
    '',
    `Generated: ${new Date().toISOString()}`,
    '',
    `Total findings: **${entries.length}**`,
    '',
    '## Summary by category',
    '',
  ];

  for (const [category, count] of [...byCategory.entries()].sort((a, b) => b[1] - a[1])) {
    lines.push(`- ${category}: ${count}`);
  }

  lines.push('', '## Findings', '');

  for (const severity of SEVERITY_ORDER) {
    const group = entries.filter((e) => e.severity === severity);
    if (group.length === 0) {
      continue;
    }
    lines.push(`### ${severity} (${group.length})`, '');
    for (const e of group) {
      lines.push(
        `- \`${e.file}:${e.line}\` **${e.ruleId}** (${e.category}) — ${e.message}`
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function formatReportJson(entries: ReportEntry[]): string {
  return JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      total: entries.length,
      entries,
    },
    null,
    2
  );
}

export async function exportReport(diagnostics: DiagnosticsProvider): Promise<void> {
  const format = await vscode.window.showQuickPick(
    [
      { label: 'Markdown', description: 'Grouped by severity', value: 'md' as const },
      { label: 'JSON', description: 'Machine-readable', value: 'json' as const },
    ],
    { placeHolder: 'Export report format' }
  );

  if (!format) {
    return;
  }

  const entries = collectReportEntries(diagnostics);
  const content =
    format.value === 'md' ? formatReportMarkdown(entries) : formatReportJson(entries);
  const ext = format.value === 'md' ? 'md' : 'json';

  const uri = await vscode.window.showSaveDialog({
    defaultUri: vscode.Uri.file(`ai-risk-report.${ext}`),
    filters:
      format.value === 'md'
        ? { Markdown: ['md'] }
        : { JSON: ['json'] },
  });

  if (!uri) {
    return;
  }

  await vscode.workspace.fs.writeFile(uri, Buffer.from(content, 'utf8'));
  void vscode.window.showInformationMessage(
    `AI Risk Visualizer: exported ${entries.length} finding(s) to ${uri.fsPath}`
  );
}
