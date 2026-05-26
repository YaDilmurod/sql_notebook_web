/**
 * Safely removes trailing semicolons, trailing whitespace, and trailing comments
 * (both single-line '--' and multi-line '/* *\/') from the end of a SQL query.
 * This preserves internal comments, which might be database optimizer hints.
 */
export function cleanTrailingSemicolons(query: string): string {
  let q = query;
  while (true) {
    const lenBefore = q.length;
    // Remove trailing whitespace (spaces, tabs, newlines, carriage returns)
    q = q.replace(/\s+$/, '');
    // Remove trailing single-line comment if it starts with --
    q = q.replace(/--[^\r\n]*$/, '');
    // Remove trailing multi-line comment if it matches /* ... */ at the end
    // (uses negative lookahead to ensure we only match a single block comment at the end)
    q = q.replace(/\/\*(?:(?!\*\/)[\s\S])*\*\/$/, '');
    // Remove trailing semicolons
    q = q.replace(/;+$/, '');
    
    // If nothing changed in this pass, we have finished cleaning
    if (q.length === lenBefore) {
      break;
    }
  }
  return q;
}
