import { Link, useParams } from 'react-router-dom';
import Seo from '../components/common/Seo';
import Avatar from '../components/common/Avatar';
import Icon from '../components/common/Icon';
import StateMessage from '../components/common/StateMessage';
import ErrorState from '../components/account/ErrorState';
import useAsync from '../hooks/useAsync';
import { getPublicProfile, isProfileMissing } from '../services/userService';
import { isApiEnabled } from '../services/apiClient';
import { safeHttpsUrl } from '../utils/accountValidation';
import { formatDate, pluralize } from '../utils/formatters';
import '../components/account/Account.css';

const LINKS = [
  { field: 'websiteUrl', label: 'Website', icon: 'globe' },
  { field: 'githubUrl', label: 'GitHub', icon: 'external' },
  { field: 'linkedinUrl', label: 'LinkedIn', icon: 'external' },
];

/** A contributor's public page: only what they chose to share, and what they have published. */
export default function PublicProfile() {
  const { username } = useParams();
  const enabled = isApiEnabled();
  const state = useAsync(async () => (enabled ? getPublicProfile(username) : null), [username, enabled]);

  if (!enabled) {
    return (
      <div className="container area">
        <StateMessage icon="info" title="Profiles are not available here" description="This copy of DevLayers is running without its API."
          actions={[{ label: 'Explore components', to: '/explore', variant: 'primary' }]} />
      </div>
    );
  }
  if (state.isInitialLoading) return <div className="container area"><div className="skeleton" style={{ height: 200 }} aria-busy="true" aria-label="Loading profile" /></div>;
  if (state.status === 'error') {
    return (
      <div className="container area">
        {isProfileMissing(state.error)
          ? <StateMessage icon="searchX" title="No contributor with that name" description="The profile does not exist or is not public."
              actions={[{ label: 'Explore components', to: '/explore', variant: 'primary' }]} />
          : <ErrorState error={state.error} retry={state.retry} title="We could not load this profile" />}
      </div>
    );
  }

  const profile = state.data;
  const components = profile.components ?? [];
  const links = LINKS.map((link) => ({ ...link, href: safeHttpsUrl(profile[link.field]) })).filter((link) => link.href);

  return (
    <div className="container area">
      <Seo title={`${profile.fullName} (@${profile.username})`} description={profile.bio || `Components published by ${profile.fullName} on DevLayers.`} path={`/users/${profile.username}`} />
      <header className="area__head">
        <Avatar name={profile.fullName} src={profile.avatarUrl} size={72} />
        <div>
          <h1 className="area__title">{profile.fullName}</h1>
          <p className="area__lead">@{profile.username} · member since {formatDate(profile.memberSince)} · {pluralize(profile.contributions ?? components.length, 'published component')}</p>
        </div>
      </header>

      {(profile.bio || links.length > 0) && (
        <section className="panel" aria-label="About">
          {profile.bio && <p style={{ marginTop: 0, whiteSpace: 'pre-wrap' }}>{profile.bio}</p>}
          {links.length > 0 && (
            <ul className="tagrow" aria-label="Links">
              {links.map((link) => (
                <li key={link.field}>
                  <a className="btn btn--secondary btn--sm" href={link.href} target="_blank" rel="noopener noreferrer nofollow ugc">
                    <Icon name={link.icon} size={14} /> {link.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="panel" aria-labelledby="pub-h">
        <h2 id="pub-h" className="panel__title">Published components</h2>
        {components.length === 0
          ? <p className="panel__note">Nothing published yet.</p>
          : (
            <ul className="community__list">
              {components.map((component) => (
                <li key={component.slug} className="community__row" style={{ justifyContent: 'space-between' }}>
                  <span>
                    <Link to={`/components/${component.slug}`} className="dtable__title">{component.name}</Link>
                    <span className="dtable__sub">{component.category}</span>
                  </span>
                  <span className="dtable__sub">{formatDate(component.publishedAt)}</span>
                </li>
              ))}
            </ul>
          )}
      </section>
    </div>
  );
}
