"use client";

import type { Column } from "./columns";
import { DataStateRow } from "./dataState";

interface DataTableProps<Row> {
  columns: readonly Column<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  loading: boolean;
  error?: unknown | null;
  onRetry?: () => void;
  emptyText?: string;
}

export function DataTable<Row>({
  columns,
  rows,
  rowKey,
  loading,
  error = null,
  onRetry,
  emptyText,
}: DataTableProps<Row>) {
  const showState = loading || error !== null || rows.length === 0;
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full min-w-[720px] border-collapse text-sm">
        <thead className="bg-muted/60">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                className={`h-9 border-b px-3 text-left text-xs font-medium whitespace-nowrap text-muted-foreground ${column.className}`}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {showState && (
            <DataStateRow
              colSpan={columns.length}
              columns={columns.length}
              loading={loading}
              error={error}
              emptyText={emptyText}
              onRetry={onRetry}
            />
          )}
          {!showState &&
            rows.map((row) => (
              <tr key={rowKey(row)} className="border-b last:border-b-0 hover:bg-muted/30">
                {columns.map((column) => (
                  <td key={column.key} className={`px-3 py-2 align-middle ${column.className}`}>
                    {column.cell({ row })}
                  </td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
