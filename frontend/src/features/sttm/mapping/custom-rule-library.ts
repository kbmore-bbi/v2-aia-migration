export type LibraryRuleRef = {
  rule_id: string;
  rule_name: string;
  expression: string;
  version: number;
};

export function customRuleSqlKey(expression: string): string {
  return expression.replace(/\s+/g, " ").trim();
}

export function matchingLibraryRule<T extends LibraryRuleRef>(
  rules: T[],
  expression: string,
): T | null {
  const key = customRuleSqlKey(expression);
  if (!key) return null;
  return rules.find((rule) => customRuleSqlKey(rule.expression) === key) ?? null;
}

export function columnRefsInExpression(expression: string): string[] {
  const matches = expression.match(/\b[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*\b/g) ?? [];
  return [...new Set(matches.map((item) => item.toUpperCase()))];
}

export function missingLibraryColumns(expression: string, available: string[]): string[] {
  const known = new Set(available.map((item) => item.toUpperCase()));
  return columnRefsInExpression(expression).filter((item) => !known.has(item));
}
