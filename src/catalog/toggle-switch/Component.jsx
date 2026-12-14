import { useState } from 'react';
import './ToggleSwitch.css';

export default function ToggleSwitch({ label = 'Email notifications', defaultChecked = true, onChange }) {
  const [checked, setChecked] = useState(defaultChecked);

  const handleChange = (event) => {
    setChecked(event.target.checked);
    onChange?.(event.target.checked);
  };

  return (
    <label className="dl-switch">
      <input className="dl-switch__input" type="checkbox" role="switch" checked={checked} onChange={handleChange} />
      <span className="dl-switch__track" aria-hidden="true">
        <span className="dl-switch__thumb" />
      </span>
      <span className="dl-switch__text">
        {label}: <strong>{checked ? 'On' : 'Off'}</strong>
      </span>
    </label>
  );
}
