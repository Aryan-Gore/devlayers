import ComponentCard from './ComponentCard';
import './ComponentGrid.css';

/** Responsive grid of ComponentCards. Pass `empty` to render a custom empty state. */
export default function ComponentGrid({ components, columns = 3, empty = null }) {
  if (!components.length) return empty;

  return (
    <ul className={`cgrid cgrid--${columns}`}>
      {components.map((component) => (
        <li key={component.id}>
          <ComponentCard component={component} />
        </li>
      ))}
    </ul>
  );
}
