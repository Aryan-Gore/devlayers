import { useMemo, useState } from 'react';
import './DataTable.css';

const ROWS = [
  { id: 1, customer: 'Northwind', amount: 2400, status: 'Paid' },
  { id: 2, customer: 'Globex', amount: 980, status: 'Pending' },
  { id: 3, customer: 'Initech', amount: 5200, status: 'Paid' },
  { id: 4, customer: 'Umbrella', amount: 310, status: 'Overdue' },
];

const COLUMNS = [
  { key: 'customer', label: 'Customer' },
  { key: 'amount', label: 'Amount' },
  { key: 'status', label: 'Status' },
];

export default function DataTable({ rows = ROWS }) {
  const [sort, setSort] = useState({ key: null, direction: 'ascending' });

  const sorted = useMemo(() => {
    if (!sort.key) return rows;
    const factor = sort.direction === 'ascending' ? 1 : -1;
    return [...rows].sort((a, b) => (a[sort.key] > b[sort.key] ? 1 : a[sort.key] < b[sort.key] ? -1 : 0) * factor);
  }, [rows, sort]);

  const toggle = (key) =>
    setSort((current) => ({
      key,
      direction: current.key === key && current.direction === 'ascending' ? 'descending' : 'ascending',
    }));

  return (
    <table className="dl-table">
      <caption className="sr-only">Recent invoices</caption>
      <thead>
        <tr>
          {COLUMNS.map((column) => (
            <th key={column.key} scope="col" aria-sort={sort.key === column.key ? sort.direction : undefined}>
              <button type="button" onClick={() => toggle(column.key)}>{column.label}</button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sorted.map((row) => (
          <tr key={row.id}>
            <td>{row.customer}</td>
            <td>{'$' + row.amount.toLocaleString()}</td>
            <td><span className={'dl-pill is-' + row.status.toLowerCase()}>{row.status}</span></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
