import { Card, TableRoot, TableHead, TableHeaderCell, TableBody, TableRow, TableCell, Pagination, EmptyState, Spinner } from '@/components/ui/ui';
import { Badge } from '@/components/ui/ui';
import { cn } from '@/lib/utils';

export interface Column<T> {
  key: string;
  label: string;
  render?: (row: T, column: Column<T>) => React.ReactNode;
  width?: string;
  align?: 'left' | 'right' | 'center';
}

export function ModuleTable<T = any>({
  columns,
  data,
  toolbar,
  footer,
  emptyTitle = 'No records yet',
  emptyDescription,
  onRowClick,
  rowKey,
}: {
  columns: Column<T>[];
  data: T[];
  toolbar?: React.ReactNode;
  footer?: React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
  rowKey: (row: T) => string;
}) {
  return (
    <div className="w-full">
      {toolbar ? <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">{toolbar}</div> : null}
      <Card className="overflow-auto">
        <div className="overflow-x-auto">
          <TableRoot>
            <TableHead>
              <tr>
                {columns.map((col) => (
                  <TableHeaderCell key={col.key} className={cn('w-auto', col.align === 'right' && 'text-right', col.align === 'center' && 'text-center')}>
                    {col.label}
                  </TableHeaderCell>
                ))}
              </tr>
            </TableHead>
            <TableBody>
              {data.length === 0 ? (
                <tr>
                  <td colSpan={columns.length || 1} className="p-0">
                    <EmptyState title={emptyTitle} description={emptyDescription} />
                  </td>
                </tr>
              ) : (
                data.map((row) => (
                  <TableRow
                    key={rowKey(row)}
                    highlight={onRowClick ? true : false}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={onRowClick ? 'cursor-pointer' : ''}
                  >
                    {columns.map((col) => (
                      <TableCell
                        key={col.key}
                        className={cn('whitespace-normal break-words', col.align === 'right' && 'text-right', col.align === 'center' && 'text-center')}
                        style={{ minWidth: col.width ? `${col.width}rem` : undefined }}
                      >
                        {col.render ? col.render(row, col) : (row as Record<string, any>)?.[col.key] ?? '-'}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </TableRoot>
        </div>
      </Card>
      {footer ? footer : null}
    </div>
  );
}

export { Pagination, Badge, Spinner };
