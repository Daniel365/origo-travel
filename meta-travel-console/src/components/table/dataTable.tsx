"use client";

import { Loader2 } from "lucide-react";
import { t } from "@/i18n";
import type { Column } from "./columns";

interface DataTableProps<Row> {
  columns: readonly Column<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  loading: boolean;
}

function StateRow({ colSpan, loading }: { colSpan: number; loading: boolean }) {
  if (loading) {
    return (
      <tr>
        <td colSpan={colSpan} className="h-24 text-center text-muted-foreground">
          <Loader2 className="mr-2 inline size-4 animate-spin" />
          {t("common.loading")}
        </td>
      </tr>
    );
  }
  return (
    <tr>
      <td colSpan={colSpan} className="h-24 text-center text-muted-foreground">
        {t("common.empty")}
      </td>
    </tr>
  );
}

export function DataTable<Row>({ columns, rows, rowKey, loading }: DataTableProps<Row>) {
  const showState = loading || rows.length === 0;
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
          {showState && <StateRow colSpan={columns.length} loading={loading} />}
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
