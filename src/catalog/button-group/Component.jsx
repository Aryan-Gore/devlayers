import { useState } from 'react';
import './ButtonGroup.css';

const OPTIONS = ['List', 'Grid', 'Board'];

export default function ButtonGroup({ options = OPTIONS, defaultValue = options[0], onChange }) {
  const [value, setValue] = useState(defaultValue);

  const select = (option) => {
    setValue(option);
    onChange?.(option);
  };

  return (
    <>
      <div className="dl-seg" role="group" aria-label="Layout view">
        {options.map((option) => (
          <button key={option} type="button" aria-pressed={value === option} onClick={() => select(option)}>
            {option}
          </button>
        ))}
      </div>
      <p className="dl-seg__out" role="status">Showing: {value}</p>
    </>
  );
}
