import { useToast } from '../../context/ToastContext';
import { useFavorite } from '../../hooks/useFavorites';
import Icon from '../common/Icon';
import cx from '../../utils/cx';
import './FavoriteButton.css';

/**
 * Toggles a browser-local favorite. Re-renders only when THIS component's
 * favorite changes. `labelled` shows the text next to the icon (details page).
 */
export default function FavoriteButton({ id, name, labelled = false, className }) {
  const [active, toggle] = useFavorite(id);
  const toast = useToast();

  const handleClick = () => {
    const nowActive = toggle();
    toast.show(nowActive ? `Saved “${name}” to favorites` : `Removed “${name}” from favorites`, { duration: 2200 });
  };

  return (
    <button
      type="button"
      className={cx('fav', active && 'is-active', labelled && 'fav--labelled', className)}
      aria-pressed={active}
      aria-label={labelled ? undefined : `${active ? 'Remove' : 'Save'} ${name} ${active ? 'from' : 'to'} favorites`}
      onClick={handleClick}
    >
      <Icon name="heart" size={18} filled={active} />
      {labelled && <span>{active ? 'Saved' : 'Save'}</span>}
    </button>
  );
}
