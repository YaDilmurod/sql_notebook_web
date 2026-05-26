// Maps stored globally at module level to persist configurations across query re-executions
export const pinnedColumnsMap = new Map<number, string[]>();
export const activeFilters = new Map<number, string>();

export function clearActiveFilter(idx: number) {
  activeFilters.delete(idx);
}
