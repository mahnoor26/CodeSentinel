# AI Code Risk Visualizer

VS Code extension that flags newly inserted or AI-accepted JavaScript/TypeScript code touching security-sensitive patterns (auth, SQL, secrets, eval, filesystem, network, crypto) and prompts you to verify before shipping.

All analysis is **local** — no source code is sent to external servers.

## Features

- Detects large insertions (paste / Copilot-style accepts) and scans them with regex + TypeScript AST rules
- Inline diagnostics (squiggles), hover explanations, and Problems panel entries
- Status bar count of Critical + High issues in the active file
- Settings, custom workspace rules, inline suppressions, and Quick Fixes
- Export Markdown or JSON risk reports

## Requirements

- Visual Studio Code **1.85+**
- Languages analysed in v1: JavaScript, TypeScript, JSX, TSX

## Install (development)

```bash
npm install
npm run compile
```

Press **F5** in VS Code to launch an Extension Development Host.

## Commands

| Command | Description |
| --- | --- |
| `AI Risk Visualizer: Open Settings` | Open extension settings |
| `AI Risk Visualizer: Export Report` | Export current findings (Markdown or JSON) |
| `AI Risk Visualizer: Rescan Workspace` | Rescan open documents |

## Settings (`aiRiskVisualizer.*`)

| Key | Default | Description |
| --- | --- | --- |
| `enabled` | `true` | Toggle scanning |
| `minSeverity` | `Medium` | Minimum severity to show (Low/Info are opt-in) |
| `disabledRules` | `[]` | Rule IDs to disable |
| `debounceMs` | `300` | Debounce before scan |
| `insertionThreshold` | `40` | Min inserted chars to treat as AI/paste candidate |

## Suppressions

```ts
// ai-risk-ignore-next-line SQL-001
const q = `SELECT * FROM users WHERE id=${id}`;

eval(x); // ai-risk-ignore-line EVAL-001

// ai-risk-ignore-file NET-001
```

Quick Fix on a diagnostic can insert line or file suppressions automatically.

## Custom rules

Create `.ai-risk-rules.json` in the workspace root:

```json
{
  "rules": [
    {
      "id": "CUSTOM-001",
      "category": "Custom",
      "severity": "High",
      "matchType": "regex",
      "pattern": "deprecatedAuth\\(",
      "languages": ["typescript", "javascript"],
      "message": "Deprecated auth helper — migrate to auth.v2.",
      "explanation": "Project policy forbids deprecatedAuth."
    }
  ]
}
```

Custom rules merge with (and can override) built-in rules by `id`. Invalid files show an error notification and are not loaded.

## Built-in rule categories

Authentication, SQL/Injection, File Path/Filesystem, Secrets/API Keys, Unsafe Eval, Network/API Calls, Deserialization, Cryptography.

## Scripts

```bash
npm test              # unit tests
npm run test:coverage # coverage for engine/rules
npm run package       # build .vsix via vsce
```

## License

MIT
