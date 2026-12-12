/** Tiny classnames helper: cx('a', cond && 'b', undefined) -> 'a b' */
export default function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}
