import { useId } from 'react';
import { SORT_OPTIONS } from '../../utils/componentFilters';
import './SortSelect.css';

export default function SortSelect({ value, onChange }) {
  const id = useId();
  return (
    <div className="sortselect">
      <label htmlFor={id}>Sort by</label>
      <select id={id} className="select" value={value} onChange={(event) => onChange(event.target.value)}>
        {SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </div>
  );
}
