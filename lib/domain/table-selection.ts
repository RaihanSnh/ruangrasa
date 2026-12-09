export type TableCombination = { table_ids: string[] };

export function isValidTableSelection(tableIds: string[], combinations: TableCombination[]) {
  if (tableIds.length === 0) return false;
  if (new Set(tableIds).size !== tableIds.length) return false;
  if (tableIds.length === 1) return true;
  return combinations.some((combination) => tableIds.every((tableId) => combination.table_ids.includes(tableId)));
}
