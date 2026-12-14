import './PrimaryButton.css';

export default function PrimaryButton({ children = 'Get started', onClick, ...props }) {
  return (
    <button type="button" className="dl-btn" onClick={onClick} {...props}>
      {children}
    </button>
  );
}

// Usage:
// <PrimaryButton onClick={() => console.log('clicked')}>Get started</PrimaryButton>
