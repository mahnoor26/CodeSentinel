import { BUILTIN_RULES } from './builtinRules';
import type { RiskRule } from './types';

/**
 * Merge built-in rules with custom rules. Custom rules with the same id override built-ins.
 */
export function mergeRuleCatalog(
  builtIn: RiskRule[] = BUILTIN_RULES,
  custom: RiskRule[] = []
): RiskRule[] {
  const map = new Map<string, RiskRule>();
  for (const rule of builtIn) {
    map.set(rule.id, rule);
  }
  for (const rule of custom) {
    map.set(rule.id, rule);
  }
  return Array.from(map.values());
}

export function filterEnabledRules(
  rules: RiskRule[],
  disabledRuleIds: string[],
  languageId: string
): RiskRule[] {
  const disabled = new Set(disabledRuleIds.map((id) => id.toUpperCase()));
  return rules.filter((rule) => {
    if (disabled.has(rule.id.toUpperCase())) {
      return false;
    }
    if (rule.languages.length === 0) {
      return true;
    }
    return rule.languages.includes(languageId);
  });
}
