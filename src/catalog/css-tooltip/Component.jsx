import './CssTooltip.css';

export default function Tooltip({ text = 'Save changes', position = 'top', children = 'Hover me' }) {
  return (
    <button type="button" className="dl-tip" data-tooltip={text} data-position={position}>
      {children}
    </button>
  );
}

// Usage:
// <Tooltip text="Save changes" position="top">Save</Tooltip>
