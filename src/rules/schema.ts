import type { MatchType, RiskRule, Severity } from './types';

const SEVERITIES: Severity[] = ['Critical', 'High', 'Medium', 'Low', 'Info'];
const MATCH_TYPES: MatchType[] = ['regex', 'ast'];

export interface SchemaValidationResult {
  ok: boolean;
  errors: string[];
  rules: RiskRule[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateRule(raw: unknown, index: number): { rule?: RiskRule; error?: string } {
  if (!isPlainObject(raw)) {
    return { error: `Rule at index ${index} must be an object` };
  }

  const id = raw.id;
  if (typeof id !== 'string' || !id.trim()) {
    return { error: `Rule at index ${index} is missing a valid string "id"` };
  }

  if (typeof raw.category !== 'string' || !raw.category.trim()) {
    return { error: `Rule ${id}: "category" must be a non-empty string` };
  }

  if (typeof raw.severity !== 'string' || !SEVERITIES.includes(raw.severity as Severity)) {
    return {
      error: `Rule ${id}: "severity" must be one of ${SEVERITIES.join(', ')}`,
    };
  }

  if (typeof raw.matchType !== 'string' || !MATCH_TYPES.includes(raw.matchType as MatchType)) {
    return {
      error: `Rule ${id}: "matchType" must be one of ${MATCH_TYPES.join(', ')}`,
    };
  }

  if (!Array.isArray(raw.languages) || raw.languages.some((l) => typeof l !== 'string')) {
    return { error: `Rule ${id}: "languages" must be an array of strings` };
  }

  if (typeof raw.message !== 'string' || !raw.message.trim()) {
    return { error: `Rule ${id}: "message" must be a non-empty string` };
  }

  if (typeof raw.explanation !== 'string' || !raw.explanation.trim()) {
    return { error: `Rule ${id}: "explanation" must be a non-empty string` };
  }

  const matchType = raw.matchType as MatchType;

  if (matchType === 'regex') {
    if (typeof raw.pattern !== 'string' || !raw.pattern) {
      return { error: `Rule ${id}: regex rules require a non-empty "pattern"` };
    }
    try {
      // Validate compile-time only
      // eslint-disable-next-line no-new
      new RegExp(raw.pattern, 'gi');
    } catch {
      return { error: `Rule ${id}: invalid regular expression pattern` };
    }
  }

  if (matchType === 'ast') {
    if (!isPlainObject(raw.astQuery)) {
      return { error: `Rule ${id}: ast rules require an "astQuery" object` };
    }
    if (typeof raw.astQuery.kind !== 'string') {
      return { error: `Rule ${id}: astQuery.kind is required` };
    }
  }

  const rule: RiskRule = {
    id: id.trim(),
    category: (raw.category as string).trim(),
    severity: raw.severity as Severity,
    matchType,
    pattern: typeof raw.pattern === 'string' ? raw.pattern : undefined,
    astQuery: isPlainObject(raw.astQuery)
      ? (raw.astQuery as unknown as RiskRule['astQuery'])
      : null,
    languages: raw.languages as string[],
    message: (raw.message as string).trim(),
    explanation: (raw.explanation as string).trim(),
  };

  return { rule };
}

/**
 * Validate a custom rule file payload (array of rules or { rules: [...] }).
 */
export function validateCustomRulesFile(payload: unknown): SchemaValidationResult {
  const errors: string[] = [];
  let list: unknown[];

  if (Array.isArray(payload)) {
    list = payload;
  } else if (isPlainObject(payload) && Array.isArray(payload.rules)) {
    list = payload.rules;
  } else {
    return {
      ok: false,
      errors: ['Custom rule file must be a JSON array of rules or an object with a "rules" array'],
      rules: [],
    };
  }

  const rules: RiskRule[] = [];
  list.forEach((item, index) => {
    const result = validateRule(item, index);
    if (result.error) {
      errors.push(result.error);
    } else if (result.rule) {
      rules.push(result.rule);
    }
  });

  return { ok: errors.length === 0, errors, rules };
}
