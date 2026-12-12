export default {
  id: 'data-table',
  name: 'Sortable Data Table',
  description: 'A compact table with status badges and click-to-sort column headers.',
  category: 'Tables',
  frameworks: ['HTML', 'React'],
  tags: ['table', 'data', 'sort', 'status'],
  author: 'DevLayers',
  license: 'MIT',
  createdAt: '2026-12-08',
  featured: false,
  stats: { likes: 1342, copies: 4975 },
  dependencies: ['react'],
  docs: 'Click a header to sort ascending, again for descending. aria-sort is updated for screen readers. Numeric columns sort by value, not text.',
  code: {
    html: `<table class="dl-table">
  <caption class="sr-only">Recent invoices</caption>
  <thead>
    <tr>
      <th scope="col"><button type="button" data-key="0" data-type="text">Customer</button></th>
      <th scope="col"><button type="button" data-key="1" data-type="number">Amount</button></th>
      <th scope="col"><button type="button" data-key="2" data-type="text">Status</button></th>
    </tr>
  </thead>
  <tbody>
    <tr><td>Northwind</td><td data-value="2400">$2,400</td><td><span class="dl-pill is-paid">Paid</span></td></tr>
    <tr><td>Globex</td><td data-value="980">$980</td><td><span class="dl-pill is-pending">Pending</span></td></tr>
    <tr><td>Initech</td><td data-value="5200">$5,200</td><td><span class="dl-pill is-paid">Paid</span></td></tr>
    <tr><td>Umbrella</td><td data-value="310">$310</td><td><span class="dl-pill is-overdue">Overdue</span></td></tr>
  </tbody>
</table>`,
    css: `.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
}

.dl-table {
  width: 100%;
  max-width: 560px;
  border-collapse: separate;
  border-spacing: 0;
  border: 1px solid #E5E7EB;
  border-radius: 14px;
  overflow: hidden;
  background: #fff;
  font-size: 14px;
}

.dl-table th,
.dl-table td {
  padding: 13px 18px;
  text-align: left;
  border-bottom: 1px solid #F3F4F6;
}

.dl-table thead th {
  background: #F9FAFB;
  border-bottom: 1px solid #E5E7EB;
}

.dl-table tbody tr:last-child td {
  border-bottom: 0;
}

.dl-table tbody tr:hover {
  background: #FFF1F2;
}

.dl-table th button {
  padding: 0;
  border: 0;
  background: none;
  color: #374151;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  cursor: pointer;
}

.dl-table th[aria-sort='ascending'] button::after { content: ' \\2191'; color: #E11D48; }
.dl-table th[aria-sort='descending'] button::after { content: ' \\2193'; color: #E11D48; }

.dl-pill {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}

.is-paid { background: #F0FDF4; color: #15803D; }
.is-pending { background: #FFFBEB; color: #B45309; }
.is-overdue { background: #FFF1F2; color: #BE123C; }`,
    javascript: `const table = document.querySelector('.dl-table');
const tbody = table.querySelector('tbody');
const headers = Array.from(table.querySelectorAll('thead th'));

function cellValue(row, index, type) {
  const cell = row.children[index];
  if (type === 'number') return Number(cell.dataset.value);
  return cell.textContent.trim().toLowerCase();
}

table.querySelector('thead').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;

  const th = button.closest('th');
  const index = Number(button.dataset.key);
  const type = button.dataset.type;
  const direction = th.getAttribute('aria-sort') === 'ascending' ? 'descending' : 'ascending';

  headers.forEach((header) => header.removeAttribute('aria-sort'));
  th.setAttribute('aria-sort', direction);

  const rows = Array.from(tbody.rows).sort((a, b) => {
    const x = cellValue(a, index, type);
    const y = cellValue(b, index, type);
    const result = x > y ? 1 : x < y ? -1 : 0;
    return direction === 'ascending' ? result : -result;
  });

  rows.forEach((row) => tbody.appendChild(row));
});`,
    react: `import { useMemo, useState } from 'react';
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
}`,
  },
};
