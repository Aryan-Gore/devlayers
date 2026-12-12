export default {
  id: 'primary-button',
  name: 'Primary Button',
  description: 'A reusable primary action button with hover, focus and pressed states.',
  category: 'Buttons',
  frameworks: ['HTML', 'React'],
  tags: ['button', 'primary', 'cta', 'action'],
  author: 'DevLayers',
  license: 'MIT',
  createdAt: '2026-11-02',
  featured: true,
  stats: { likes: 1284, copies: 5120 },
  dependencies: ['react'],
  docs: 'Drop the button anywhere. Colors, radius and padding are exposed as CSS custom properties (--dl-btn-*) so you can theme it without editing the rules.',
  code: {
    html: `<button class="dl-btn" type="button">Get started</button>`,
    css: `.dl-btn {
  --dl-btn-bg: #E11D48;
  --dl-btn-bg-hover: #BE123C;
  --dl-btn-color: #FFFFFF;
  --dl-btn-radius: 10px;
  --dl-btn-padding: 14px 28px;

  padding: var(--dl-btn-padding);
  border: 0;
  border-radius: var(--dl-btn-radius);
  background: var(--dl-btn-bg);
  color: var(--dl-btn-color);
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(17, 24, 39, 0.15);
  transition: background 160ms ease, transform 160ms ease, box-shadow 160ms ease;
}

.dl-btn:hover {
  background: var(--dl-btn-bg-hover);
  box-shadow: 0 6px 16px rgba(225, 29, 72, 0.3);
}

.dl-btn:active {
  transform: translateY(1px);
}

.dl-btn:focus-visible {
  outline: 3px solid #FECDD3;
  outline-offset: 2px;
}`,
    javascript: `const button = document.querySelector('.dl-btn');

button.addEventListener('click', () => {
  button.textContent = 'Done!';
  setTimeout(() => {
    button.textContent = 'Get started';
  }, 1200);
});`,
    react: `import './PrimaryButton.css';

export default function PrimaryButton({ children = 'Get started', onClick, ...props }) {
  return (
    <button type="button" className="dl-btn" onClick={onClick} {...props}>
      {children}
    </button>
  );
}

// Usage:
// <PrimaryButton onClick={() => console.log('clicked')}>Get started</PrimaryButton>`,
  },
};
