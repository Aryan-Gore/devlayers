import Seo from '../components/common/Seo';
import './Community.css';

/**
 * The basic rules of this installation. The operator of a public DevLayers site should review these with their own
 * legal advice and replace them with their own terms before launch (see the README's production checklist).
 */
export default function Terms() {
  return (
    <div className="container community">
      <Seo title="Terms of use" description="The rules for using DevLayers accounts and contributing components." path="/terms" />
      <header className="community__head">
        <h1 className="community__title">Terms of use</h1>
        <p className="community__lead">The short version of how accounts and contributions work on DevLayers.</p>
      </header>

      <section className="community__card">
        <h2>Your account</h2>
        <ul className="community__list">
          <li>Use your real contact email: we use it to verify your account and for password reset emails.</li>
          <li>Keep your password private. Anything done while signed in as you is your responsibility.</li>
          <li>We store your name, username, email address and a one-way hash of your password. We never store the password itself.</li>
          <li>Sign-in uses a session cookie that is strictly necessary for the site to work. There is no advertising or tracking.</li>
        </ul>
      </section>

      <section className="community__card">
        <h2>Contributing components</h2>
        <ul className="community__list">
          <li>Only submit code you wrote or have the right to share, under the license you choose (MIT by default).</li>
          <li>Components must not contain malware, hidden tracking, or code meant to harm people or sites that use it.</li>
          <li>Moderators review every submission. They may ask for changes, reject a submission, or remove a published component.</li>
          <li>Your username and the components you published appear on your public profile. Your email address is never shown.</li>
        </ul>
      </section>

      <section className="community__card">
        <h2>Keeping the site safe</h2>
        <ul className="community__list">
          <li>Accounts that abuse the site can be suspended by an administrator.</li>
          <li>Do not try to access other people’s accounts or data, or to overload the service.</li>
        </ul>
      </section>
    </div>
  );
}
