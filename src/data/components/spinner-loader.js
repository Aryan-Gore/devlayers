export default {
  id: 'spinner-loader',
  name: 'Spinner Loaders',
  description: 'Three lightweight pure-CSS loaders: ring, dots and progress bar.',
  category: 'Loaders',
  frameworks: ['HTML', 'React'],
  tags: ['loader', 'spinner', 'loading', 'css'],
  author: 'DevLayers',
  license: 'MIT',
  createdAt: '2026-10-09',
  featured: false,
  stats: { likes: 744, copies: 2890 },
  dependencies: ['react'],
  docs: 'No JavaScript required. Change --dl-speed to speed up or slow down every loader at once. Animations are disabled for users who prefer reduced motion.',
  code: {
    html: `<div class="dl-loaders" role="status" aria-label="Loading">
  <div class="dl-ring"></div>
  <div class="dl-dots"><span></span><span></span><span></span></div>
  <div class="dl-bar"><span></span></div>
</div>`,
    css: `.dl-loaders {
  --dl-color: #E11D48;
  --dl-speed: 0.9s;
  display: flex;
  align-items: center;
  gap: 48px;
}

.dl-ring {
  width: 44px;
  height: 44px;
  border: 4px solid #FFE4E6;
  border-top-color: var(--dl-color);
  border-radius: 50%;
  animation: dl-spin var(--dl-speed) linear infinite;
}

.dl-dots {
  display: flex;
  gap: 8px;
}

.dl-dots span {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--dl-color);
  animation: dl-bounce var(--dl-speed) ease-in-out infinite;
}

.dl-dots span:nth-child(2) { animation-delay: 0.15s; }
.dl-dots span:nth-child(3) { animation-delay: 0.3s; }

.dl-bar {
  width: 140px;
  height: 6px;
  overflow: hidden;
  border-radius: 999px;
  background: #FFE4E6;
}

.dl-bar span {
  display: block;
  width: 40%;
  height: 100%;
  border-radius: 999px;
  background: var(--dl-color);
  animation: dl-slide calc(var(--dl-speed) * 1.6) ease-in-out infinite;
}

@keyframes dl-spin {
  to { transform: rotate(360deg); }
}

@keyframes dl-bounce {
  0%, 80%, 100% { transform: scale(0.6); opacity: 0.5; }
  40% { transform: scale(1); opacity: 1; }
}

@keyframes dl-slide {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(350%); }
}

@media (prefers-reduced-motion: reduce) {
  .dl-ring, .dl-dots span, .dl-bar span { animation: none; }
}`,
    javascript: '',
    react: `import './SpinnerLoaders.css';

export default function SpinnerLoaders({ label = 'Loading' }) {
  return (
    <div className="dl-loaders" role="status" aria-label={label}>
      <div className="dl-ring" />
      <div className="dl-dots">
        <span />
        <span />
        <span />
      </div>
      <div className="dl-bar">
        <span />
      </div>
    </div>
  );
}`,
  },
};
