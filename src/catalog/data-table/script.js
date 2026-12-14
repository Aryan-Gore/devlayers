const table = document.querySelector('.dl-table');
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
});
