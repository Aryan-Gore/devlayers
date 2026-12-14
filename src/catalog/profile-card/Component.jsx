import { useState } from 'react';
import './ProfileCard.css';

export default function ProfileCard({
  name = 'Ava Morgan',
  role = 'Senior Product Designer',
  stats = { projects: 48, followers: 1204, reviews: 96 },
}) {
  const [following, setFollowing] = useState(false);
  const initials = name.split(' ').map((part) => part[0]).join('');

  return (
    <article className="dl-profile">
      <div className="dl-profile__avatar" aria-hidden="true">{initials}</div>
      <h3 className="dl-profile__name">{name}</h3>
      <p className="dl-profile__role">{role}</p>
      <dl className="dl-profile__stats">
        <div><dt>Projects</dt><dd>{stats.projects}</dd></div>
        <div><dt>Followers</dt><dd>{(stats.followers + (following ? 1 : 0)).toLocaleString('en-US')}</dd></div>
        <div><dt>Reviews</dt><dd>{stats.reviews}</dd></div>
      </dl>
      <button
        type="button"
        className="dl-profile__follow"
        aria-pressed={following}
        onClick={() => setFollowing((value) => !value)}
      >
        {following ? 'Following' : 'Follow'}
      </button>
    </article>
  );
}
