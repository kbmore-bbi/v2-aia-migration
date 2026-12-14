import { ctePublicAlias, relationAliasFor, unwrapCteDefinitionSql } from "@/features/sttm/mapping/relation-alias";

export type CteColumnRename = { from: string; to: string };

function outputNames(sql: string): string[] {
  const text = unwrapCteDefinitionSql(sql);
  return [...text.matchAll(/\bAS\s+("(?:[^"]|"")*"|[A-Za-z_][A-Za-z0-9_$]*)/gi)]
    .map((match) => match[1].replace(/^"|"$/g, ""));
}

/** Pair column aliases that were renamed. Added or removed columns are not paired. */
export function pairColumnRenames(before: string[], after: string[]): CteColumnRename[] {
  const afterKeys = new Set(after.map((name) => name.toUpperCase()));
  const beforeKeys = new Set(before.map((name) => name.toUpperCase()));
  const removed = before.filter((name) => !afterKeys.has(name.toUpperCase()));
  const added = after.filter((name) => !beforeKeys.has(name.toUpperCase()));
  if (!removed.length || removed.length !== added.length) return [];
  return removed.map((from, index) => ({ from, to: added[index] }));
}

export function cteColumnRenames(previousSql: string, nextSql: string): CteColumnRename[] {
  return pairColumnRenames(outputNames(previousSql), outputNames(nextSql));
}

function addName(names: Set<string>, value: string | null | undefined) {
  const trimmed = String(value ?? "").trim();
  if (trimmed) names.add(trimmed);
}

/** Names this CTE is referred to by: its saved name, its SQL alias, and WITH names in its SQL. */
export function cteColumnQualifiers(sourceId: string, sourceName: string, sql: string): string[] {
  const names = new Set<string>();
  addName(names, sourceName);
  addName(names, ctePublicAlias(sourceName));
  if (sourceId) addName(names, relationAliasFor(sourceId, sourceName));
  for (const match of sql.matchAll(/\bWITH\s+([A-Za-z_][A-Za-z0-9_$]*)\s+AS\s*\(/gi)) addName(names, match[1]);
  return [...names];
}

/** Names that belong to the CTE record itself, not a WITH written inside its SQL. */
export function cteOwnQualifiers(sourceId: string, sourceName: string): string[] {
  const names = new Set<string>();
  addName(names, sourceName);
  addName(names, ctePublicAlias(sourceName));
  if (sourceId) addName(names, relationAliasFor(sourceId, sourceName));
  return [...names];
}

export function cteSqlAlias(sourceId: string, sourceName: string): string {
  return sourceId.startsWith("sql-cte:") ? relationAliasFor(sourceId, sourceName) : ctePublicAlias(sourceName);
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// A backslash keeps the next character inside the literal, so \' does not end the
// string and hide the CTE reference that follows it.
const SQL_LITERAL = String.raw`'(?:\\.|''|[^'])*'|\$\$[\s\S]*?\$\$|--[^\r\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|""|[^"])*"`;

/** Rewrite qualifier.column outside strings and comments. */
export function rewriteCteColumnReference(text: string, qualifiers: string[], rename: CteColumnRename): string {
  if (!text || !qualifiers.length || !rename.from) return text;
  const qualifier = qualifiers.map(escapeRegExp).join("|");
  const pattern = new RegExp(
    `${SQL_LITERAL}|\\b(${qualifier})\\.${escapeRegExp(rename.from)}\\b`,
    "gi",
  );
  return text.replace(pattern, (token, prefix: string | undefined) => (prefix ? `${prefix}.${rename.to}` : token));
}

export function rewriteCteQualifier(text: string, qualifiers: string[], nextQualifier: string): string {
  if (!text || !qualifiers.length || !nextQualifier) return text;
  const from = qualifiers
    .filter((name) => name.toLowerCase() !== nextQualifier.toLowerCase())
    .sort((left, right) => right.length - left.length);
  if (!from.length) return text;
  // An underscore is part of the name, so cte_source does not match inside cte_source_abc.
  const pattern = new RegExp(
    `${SQL_LITERAL}|(?<![A-Za-z0-9_$])(${from.map(escapeRegExp).join("|")})(?=\\s*\\.)`,
    "gi",
  );
  return text.replace(pattern, (token, prefix: string | undefined) => (prefix ? nextQualifier : token));
}

function sqlCteUploadedName(sourceId: string): string {
  if (!sourceId.startsWith("sql-cte:")) return "";
  const encoded = sourceId.slice(sourceId.lastIndexOf(":") + 1);
  try {
    return decodeURIComponent(encoded);
  } catch {
    return encoded;
  }
}

/** previous_extra written as previous.extra, which is still the same CTE. */
function addSplitAlias(names: Set<string>, alias: string, shorter: string, longer: string) {
  const stem = shorter.trim();
  const full = longer.trim();
  if (!alias || !stem || !full.toLowerCase().startsWith(`${stem.toLowerCase()}_`)) return;
  const extra = full.slice(stem.length + 1);
  if (extra && !extra.includes(".")) addName(names, `${alias}.${extra}`);
}

/**
 * Aliases this CTE no longer uses. The uploaded id keeps the original name, so a
 * later rename still has to replace cte_source and a split cte_source.abc.
 */
export function priorCteQualifiers(
  sourceId: string,
  previousName: string,
  nextName: string,
  includePlainName: boolean,
  reserved: string[] = [],
): string[] {
  const nextAlias = cteSqlAlias(sourceId, nextName);
  const names = new Set<string>();
  const changed = previousName.trim().toLowerCase() !== nextName.trim().toLowerCase();
  if (changed) {
    const previousAlias = cteSqlAlias(sourceId, previousName);
    addName(names, previousAlias);
    if (includePlainName) {
      addName(names, previousName);
      addName(names, ctePublicAlias(previousName));
    }
    addSplitAlias(names, previousAlias, previousName, nextName);
  }
  const originalName = sqlCteUploadedName(sourceId);
  if (originalName) {
    const originalAlias = cteSqlAlias(sourceId, originalName);
    addName(names, originalAlias);
    addSplitAlias(names, originalAlias, originalName, previousName);
    addSplitAlias(names, originalAlias, originalName, nextName);
  }
  const blocked = new Set(
    [nextAlias, nextName, ctePublicAlias(nextName), ...reserved]
      .map((name) => name.trim().toLowerCase())
      .filter(Boolean),
  );
  return [...names].filter((name) => name && !blocked.has(name.toLowerCase()));
}

/**
 * Every column qualifier for this CTE becomes the new alias.
 * Older aliases, including a split form such as cte_source.abc, are included.
 * The name inside an uploaded WITH stays as written.
 */
export function rewriteCteNameReferences(
  text: string,
  sourceId: string,
  previousName: string,
  nextName: string,
  includePlainName: boolean,
  reserved: string[] = [],
): string {
  if (!text) return text;
  const nextAlias = cteSqlAlias(sourceId, nextName);
  const qualifiers = priorCteQualifiers(sourceId, previousName, nextName, includePlainName, reserved);
  if (!qualifiers.length || !nextAlias) return text;
  return rewriteCteQualifier(text, qualifiers, nextAlias);
}

function sqlCode(text: string) {
  return text.replace(new RegExp(SQL_LITERAL, "g"), " ");
}

export function textUsesCteColumn(text: string | null | undefined, qualifiers: string[], column: string): boolean {
  if (!text || !qualifiers.length || !column) return false;
  return new RegExp(`\\b(?:${qualifiers.map(escapeRegExp).join("|")})\\.${escapeRegExp(column)}\\b`, "i").test(sqlCode(text));
}

export function textUsesCteQualifier(text: string | null | undefined, qualifiers: string[]): boolean {
  if (!text || !qualifiers.length) return false;
  const from = [...qualifiers].sort((left, right) => right.length - left.length);
  return new RegExp(`(?<![A-Za-z0-9_$])(?:${from.map(escapeRegExp).join("|")})\\s*\\.`, "i").test(sqlCode(text));
}

/**
 * Bring saved mapping text in line with the CTE names currently on this mapping.
 * Older uploaded aliases such as cte_source are included. The inner WITH name stays.
 */
export function refreshCteReferenceText(
  text: string,
  sources: Array<{ id: string; sourceName: string }>,
  field: "row" | "sql",
): string {
  if (!text.trim() || !sources.length) return text;
  return sources.reduce((current, source) => {
    const reserved = sources
      .filter((item) => item.id !== source.id)
      .flatMap((item) => cteOwnQualifiers(item.id, item.sourceName));
    const includePlainName = field === "row" || !source.id.startsWith("sql-cte:");
    return rewriteCteNameReferences(current, source.id, source.sourceName, source.sourceName, includePlainName, reserved);
  }, text);
}

export function rewriteCteSqlReferences(previousSql: string, nextSql: string, sourceId: string, sourceName: string): string {
  const renames = cteColumnRenames(previousSql, nextSql);
  const qualifiers = cteColumnQualifiers(sourceId, sourceName, previousSql);
  return renames.reduce((text, rename) => rewriteCteColumnReference(text, qualifiers, rename), nextSql);
}
