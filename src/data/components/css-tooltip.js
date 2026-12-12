export default {
  id: 'css-tooltip',
  name: 'CSS Tooltip',
  description: 'A keyboard-accessible tooltip in four positions with zero JavaScript.',
  category: 'Tooltips',
  frameworks: ['HTML', 'React'],
  tags: ['tooltip', 'hint', 'popover', 'css'],
  author: 'DevLayers',
  license: 'MIT',
  createdAt: '2026-09-30',
  featured: false,
  stats: { likes: 612, copies: 2240 },
  dependencies: ['react'],
  docs: 'Set data-tooltip for the text and data-position to top, bottom, left or right. The tooltip shows on hover and keyboard focus.',
  code: {
    html: `<div class="dl-tips">
  <button class="dl-tip" data-tooltip="Save changes" data-position="top" type="button">Top</button>
  <button class="dl-tip" data-tooltip="Copy link" data-position="right" type="button">Right</button>
  <button class="dl-tip" data-tooltip="Download file" data-position="bottom" type="button">Bottom</button>
  <button class="dl-tip" data-tooltip="Share with team" data-position="left" type="button">Left</button>
</div>`,
    css: `.dl-tips {
  display: flex;
  gap: 56px;
}

.dl-tip {
  position: relative;
  padding: 10px 18px;
  border: 1px solid #D1D5DB;
  border-radius: 10px;
  background: #fff;
  font-weight: 600;
  cursor: pointer;
}

.dl-tip::after {
  content: attr(data-tooltip);
  position: absolute;
  padding: 6px 10px;
  border-radius: 8px;
  background: #111827;
  color: #fff;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transition: opacity 160ms ease, transform 160ms ease;
}

.dl-tip:hover::after,
.dl-tip:focus-visible::after {
  opacity: 1;
}

.dl-tip[data-position='top']::after {
  bottom: calc(100% + 10px);
  left: 50%;
  transform: translate(-50%, 4px);
}
.dl-tip[data-position='top']:hover::after,
.dl-tip[data-position='top']:focus-visible::after {
  transform: translate(-50%, 0);
}

.dl-tip[data-position='bottom']::after {
  top: calc(100% + 10px);
  left: 50%;
  transform: translate(-50%, -4px);
}
.dl-tip[data-position='bottom']:hover::after,
.dl-tip[data-position='bottom']:focus-visible::after {
  transform: translate(-50%, 0);
}

.dl-tip[data-position='left']::after {
  right: calc(100% + 10px);
  top: 50%;
  transform: translate(4px, -50%);
}
.dl-tip[data-position='left']:hover::after,
.dl-tip[data-position='left']:focus-visible::after {
  transform: translate(0, -50%);
}

.dl-tip[data-position='right']::after {
  left: calc(100% + 10px);
  top: 50%;
  transform: translate(-4px, -50%);
}
.dl-tip[data-position='right']:hover::after,
.dl-tip[data-position='right']:focus-visible::after {
  transform: translate(0, -50%);
}`,
    javascript: '',
    react: `import './CssTooltip.css';

export default function Tooltip({ text, position = 'top', children }) {
  return (
    <button type="button" className="dl-tip" data-tooltip={text} data-position={position}>
      {children}
    </button>
  );
}

// Usage:
// <Tooltip text="Save changes" position="top">Save</Tooltip>`,
  },
};
