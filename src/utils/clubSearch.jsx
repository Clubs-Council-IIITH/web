/**
 * Search-box (DataGrid quick filter) matcher for a club column.
 *
 * Tables show a club by its name, or by its cid, while the other one is only
 * carried on the row. The default quick filter only looks at the cell's own
 * value, so searching a club's name would miss rows showing its cid and the
 * other way round. This matches the typed text against every value
 * `getTexts(row)` returns (the cid and the name), case-insensitively.
 *
 * Usage: column `getApplyQuickFilterFn: clubQuickFilter((row) => [row.clubid, row.clubName])`
 */
export function clubQuickFilter(getTexts) {
  return (searchValue) => {
    const needle = String(searchValue ?? "").trim().toLowerCase();
    if (!needle) return null;
    // DataGrid calls this with (cellValue, row, column, apiRef)
    return (cellValue, row) =>
      getTexts(row ?? {}).some(
        (text) => text != null && String(text).toLowerCase().includes(needle),
      );
  };
}

/** cid to name lookup out of the allClubs query result. */
export function clubNameMap(allClubs = []) {
  return (allClubs || []).reduce((acc, club) => {
    if (club.cid) acc[club.cid] = club.name;
    if (club._id) acc[club._id] = club.name;
    return acc;
  }, {});
}
