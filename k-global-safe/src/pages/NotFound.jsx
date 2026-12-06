import { Link } from 'react-router-dom';
import SEO from '../components/SEO.jsx';

export default function NotFound() {
  return (
    <>
      <SEO title="Page not found" />
      <section className="section">
        <div className="shell shell-narrow" style={{ textAlign: 'center', padding: '80px 0' }}>
          <p className="eyebrow">Error 404</p>
          <h1 className="display">This stage is empty.</h1>
          <p className="lede" style={{ margin: '18px auto 32px', maxWidth: '46ch' }}>
            The page you are looking for has moved or no longer exists. Continue exploring auditions,
            artists and company news.
          </p>
          <div className="btn-row" style={{ justifyContent: 'center' }}>
            <Link className="btn btn-primary" to="/">Back to home</Link>
            <Link className="btn btn-ghost" to="/auditions">View auditions</Link>
          </div>
        </div>
      </section>
    </>
  );
}
