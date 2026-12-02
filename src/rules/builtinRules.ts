import { JS_TS_LANGUAGES, RiskRule } from './types';

const langs = [...JS_TS_LANGUAGES];

/**
 * v1 built-in risk catalog (SRS Section 3).
 * Data-driven — extend via .ai-risk-rules.json without changing core logic.
 */
export const BUILTIN_RULES: RiskRule[] = [
  // --- Authentication and Authorization ---
  {
    id: 'AUTH-001',
    category: 'Authentication and Authorization',
    severity: 'Critical',
    matchType: 'regex',
    pattern:
      '(?:password|passwd|pwd|secret|token|api[_-]?key)\\s*===?\\s*[\'"`][^\'"`]+[\'"`]|[\'"`][^\'"`]+[\'"`]\\s*===?\\s*(?:password|passwd|pwd|secret|token)',
    languages: langs,
    message: 'Hardcoded credential compared in an auth check.',
    explanation:
      'Comparing secrets or passwords to string literals embeds credentials in source and is trivial to bypass or leak. Use a secure password hash verifier or secret store.',
  },
  {
    id: 'AUTH-002',
    category: 'Authentication and Authorization',
    severity: 'Critical',
    matchType: 'regex',
    pattern:
      '(?:jwt\\.sign|sign\\s*\\()[^;\\n]*[\'"`][^\'"`]{4,}[\'"`]|secret\\s*[:=]\\s*[\'"`][^\'"`]{4,}[\'"`]',
    languages: langs,
    message: 'JWT secret or signing key appears as a string literal.',
    explanation:
      'Hardcoded signing keys ship into repos and builds. Load secrets from environment variables or a secrets manager.',
  },
  {
    id: 'AUTH-003',
    category: 'Authentication and Authorization',
    severity: 'High',
    matchType: 'regex',
    pattern: 'jwt\\.verify\\s*\\(',
    languages: langs,
    message: 'Token verification call — ensure it is wrapped in try/catch error handling.',
    explanation:
      'jwt.verify throws on invalid tokens. Missing error handling can crash the process or leak stack details. Wrap verification in try/catch and return a controlled auth failure.',
  },
  {
    id: 'AUTH-004',
    category: 'Authentication and Authorization',
    severity: 'High',
    matchType: 'regex',
    pattern:
      '(?:req\\.(?:body|query|params)|request\\.(?:body|query|params))\\.(?:isAdmin|role|roles|admin|permissions?)\\b',
    languages: langs,
    message: 'Authorization check uses a client-supplied role or flag.',
    explanation:
      'Trusting req.body.isAdmin (or similar) lets attackers escalate privileges. Re-check roles from a trusted server-side session or database record.',
  },

  // --- SQL / Injection ---
  {
    id: 'SQL-001',
    category: 'SQL / Injection',
    severity: 'Critical',
    matchType: 'regex',
    // Start only on real SQL verbs — do NOT include FROM/WHERE alone (case-insensitive
    // "from" false-positives on `import … from '…'` and paints a range down to later `${…}`).
    pattern: '\\b(?:SELECT|INSERT|UPDATE|DELETE)\\b[\\s\\S]{0,200}\\$\\{',
    languages: langs,
    message: 'Template-literal SQL with an interpolated variable — use a parameterised query instead.',
    explanation:
      'Interpolating variables directly into SQL text allows attacker-controlled input to alter the query (SQL injection). Use parameterised statements or an ORM query builder.',
  },
  {
    id: 'SQL-002',
    category: 'SQL / Injection',
    severity: 'Critical',
    matchType: 'ast',
    astQuery: {
      kind: 'CallExpression',
      names: ['query', 'exec', 'execute', 'raw'],
      predicates: ['sqlConcatOrTemplateArg'],
    },
    languages: langs,
    message: 'Database query built from string concatenation or interpolation.',
    explanation:
      'Passing concatenated SQL into query/exec sinks is a classic injection path. Prefer bound parameters.',
  },
  {
    id: 'SQL-003',
    category: 'SQL / Injection',
    severity: 'High',
    matchType: 'regex',
    pattern:
      '(?:\\.find|\\.findOne|\\.findMany|\\.updateMany|\\.deleteMany|\\.aggregate)\\s*\\(\\s*(?:req|request)\\.(?:body|query|params)\\b',
    languages: langs,
    message: 'NoSQL query object built directly from unsanitised request input.',
    explanation:
      'Passing req.body into find/update can enable operator injection ($gt, $ne). Whitelist fields and coerce types before querying.',
  },

  // --- File Path / Filesystem ---
  {
    id: 'FS-001',
    category: 'File Path / Filesystem',
    severity: 'High',
    matchType: 'regex',
    pattern:
      '(?:fs\\.(?:readFile|readFileSync|writeFile|writeFileSync|appendFile|open|createReadStream|createWriteStream)|readFile|writeFile)\\s*\\(\\s*(?:req|request)\\.(?:body|query|params)',
    languages: langs,
    message: 'Filesystem path built from user input without an allow-list check.',
    explanation:
      'User-controlled paths enable reading or writing arbitrary files. Resolve against a base directory and reject paths that escape it.',
  },
  {
    id: 'FS-002',
    category: 'File Path / Filesystem',
    severity: 'Critical',
    matchType: 'regex',
    // Intentionally does NOT match bare "../" (that false-positives on relative imports).
    // Flag path.join/resolve when an argument looks user-influenced.
    pattern:
      'path\\.(?:join|resolve)\\s*\\([^)\\n]*(?:req\\.(?:body|query|params)|request\\.(?:body|query|params)|userInput|fileName|filename|filePath|userPath)[^)\\n]*\\)',
    languages: langs,
    message: 'Possible path traversal pattern involving user-influenced path segments.',
    explanation:
      'Path segments like ../ can escape intended directories. Canonicalise with path.resolve and verify the result stays under an allow-listed root.',
  },

  // --- Secrets / API Keys ---
  {
    id: 'SEC-001',
    category: 'Secrets / API Keys',
    severity: 'Critical',
    matchType: 'regex',
    pattern:
      '(?:(?:api[_-]?key|apikey|access[_-]?token|auth[_-]?token|secret|password|passwd)\\s*[:=]\\s*[\'"`](?:sk-|AKIA|ghp_|xox[baprs]-)[^\'"`]{8,}[\'"`])|(?:(?:api[_-]?key|apikey|token|secret)\\s*[:=]\\s*[\'"`][A-Za-z0-9+/=_-]{32,}[\'"`])',
    languages: langs,
    message: 'String literal matches a common API-key or token shape assigned to a secret-named variable.',
    explanation:
      'Hardcoded API keys are frequently leaked via git history. Rotate the key and load it from environment configuration instead.',
  },
  {
    id: 'SEC-002',
    category: 'Secrets / API Keys',
    severity: 'Critical',
    matchType: 'regex',
    pattern:
      '(?:AWS(?:_SECRET)?_ACCESS_KEY(?:_ID)?|AZURE_(?:CLIENT_SECRET|STORAGE_KEY)|GOOGLE_APPLICATION_CREDENTIALS|GCP_PRIVATE_KEY)\\s*[:=]\\s*[\'"`][^\'"`]+[\'"`]|[\'"`]AKIA[0-9A-Z]{16}[\'"`]',
    languages: langs,
    message: 'Cloud provider credential pattern detected as a string literal.',
    explanation:
      'Cloud credentials in source grant account access if the repo leaks. Use IAM roles, secret managers, or environment injection.',
  },

  // --- Unsafe Eval / Dynamic Execution ---
  {
    id: 'EVAL-001',
    category: 'Unsafe Eval / Dynamic Execution',
    severity: 'Critical',
    matchType: 'ast',
    astQuery: {
      kind: 'CallExpression',
      name: 'eval',
    },
    languages: langs,
    message: 'Use of eval() — avoid executing dynamic code.',
    explanation:
      'eval runs arbitrary JavaScript in the current scope. Attacker-controlled input leads to remote code execution. Prefer safe parsers or explicit allow-listed operations.',
  },
  {
    id: 'EVAL-002',
    category: 'Unsafe Eval / Dynamic Execution',
    severity: 'High',
    matchType: 'ast',
    astQuery: {
      kind: 'NewExpression',
      name: 'Function',
      predicates: ['constructedFromVariable'],
    },
    languages: langs,
    message: 'new Function(...) constructed from a variable or expression.',
    explanation:
      'new Function is another form of dynamic code execution. Building it from variables is nearly as dangerous as eval.',
  },
  {
    id: 'EVAL-003',
    category: 'Unsafe Eval / Dynamic Execution',
    severity: 'Critical',
    matchType: 'regex',
    pattern:
      '(?:child_process\\.)?(?:exec|execSync|spawn|spawnSync|execFile)\\s*\\(\\s*(?:[\'"`][^\'"`]*[\'"`]\\s*\\+|`[^`]*\\$\\{|[a-zA-Z_$][\\w$]*\\s*\\+|.*(?:req|request)\\.(?:body|query|params))',
    languages: langs,
    message: 'Shell command built with concatenation or unsanitised input.',
    explanation:
      'Passing unsanitised input into child_process.exec enables command injection. Use execFile with argument arrays and strict validation.',
  },

  // --- Network / API Calls ---
  {
    id: 'NET-001',
    category: 'Network / API Calls',
    severity: 'High',
    matchType: 'regex',
    pattern:
      '(?:fetch|axios(?:\\.(?:get|post|put|delete|patch|request))?|http(?:s)?\\.request)\\s*\\(\\s*(?:req|request)\\.(?:body|query|params)',
    languages: langs,
    message: 'HTTP request URL built from unsanitised input (SSRF risk).',
    explanation:
      'Fetching attacker-controlled URLs can reach internal services (SSRF). Allow-list hosts and schemes before requesting.',
  },
  {
    id: 'NET-002',
    category: 'Network / API Calls',
    severity: 'Critical',
    matchType: 'regex',
    pattern: 'rejectUnauthorized\\s*:\\s*false',
    languages: langs,
    message: 'TLS certificate verification is disabled.',
    explanation:
      'rejectUnauthorized: false disables certificate checks and enables man-in-the-middle attacks. Fix trust stores instead of disabling verification.',
  },

  // --- Deserialization ---
  {
    id: 'DES-001',
    category: 'Deserialization',
    severity: 'Medium',
    matchType: 'regex',
    pattern:
      'JSON\\.parse\\s*\\(\\s*(?:req|request)\\.(?:body|query|params|rawBody)?',
    languages: langs,
    message: 'JSON.parse on request data — avoid feeding the result into dynamic execution or prototype-sensitive sinks.',
    explanation:
      'Parsing untrusted JSON is fine if the result is treated carefully. Do not pass it into eval-like APIs or merge it into prototypes without sanitisation.',
  },
  {
    id: 'DES-002',
    category: 'Deserialization',
    severity: 'Critical',
    matchType: 'regex',
    pattern: '(?:unserialize|node-serialize|serialize\\.unserialize)\\s*\\(',
    languages: langs,
    message: 'Insecure deserialization library/function detected.',
    explanation:
      'Libraries like node-serialize can execute code during deserialization. Prefer JSON with schema validation.',
  },

  // --- Cryptography ---
  {
    id: 'CRYPTO-001',
    category: 'Cryptography',
    severity: 'High',
    matchType: 'regex',
    pattern:
      'createHash\\s*\\(\\s*[\'"`](?:md5|sha1|des)[\'"`]|createCipher(?:iv)?\\s*\\(\\s*[\'"`]des',
    languages: langs,
    message: 'Known-weak cryptographic algorithm used (md5, sha1, or des).',
    explanation:
      'MD5/SHA1 are broken for collision resistance; DES is too weak for confidentiality. Use SHA-256+ for integrity and modern KDFs (bcrypt/scrypt/argon2) for passwords.',
  },
  {
    id: 'CRYPTO-002',
    category: 'Cryptography',
    severity: 'Medium',
    matchType: 'regex',
    pattern:
      '(?:(?:iv|IV|salt|SALT)\\s*[:=]\\s*(?:Buffer\\.from\\s*\\(\\s*[\'"`][^\'"`]+[\'"`]|[\'"`][0-9a-fA-F]{8,}[\'"`]))',
    languages: langs,
    message: 'Hardcoded initialization vector (IV) or static salt.',
    explanation:
      'Static IVs/salts weaken encryption and password hashing. Generate a fresh random IV/salt per operation.',
  },
];
