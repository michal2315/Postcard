/**
 * A half-open date range: `from` is included, `to` is excluded.
 * Either end can be missing, which means "unbounded" on that side.
 * Both are ISO date strings (yyyy-mm-dd).
 */
export interface DateRange {
  from: string | null;
  to: string | null;
}
