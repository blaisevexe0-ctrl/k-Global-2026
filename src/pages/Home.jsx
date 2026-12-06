import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SEO from '../components/SEO.jsx';
import { useSite } from '../lib/site.jsx';
import { api, formatDate } from '../lib/api.js';
import { PageLoader } from '../components/UI.jsx';

function SectionHead({ heading, subheading, link, linkLabel }) {
  return (
    <div className="section-head">
      <div>
        {subheading ? <p className="eyebrow">{subheading}</p> : null}
        <h2 className="display">{heading}</h2>
      </div>
      {link ? (
        <Link to={link} className="link-arrow">
          {linkLabel || 'View all'} <span aria-hidden="true">→</span>
        </Link>
      ) : null}
    </div>
  );
}

export function AuditionCard({ audition }) {
  return (
    <article className="audition-card">
      <Link to={`/auditions/${audition.slug}`} className="audition-media">
        <img src={audition.image} alt="" loading="lazy" />
        <span className={`badge badge-${audition.isOpen ? 'open' : 'closed'}`}>
          {audition.isOpen ? 'Open' : audition.phase === 'upcoming' ? 'Upcoming' : 'Closed'}
        </span>
      </Link>
      <div className="audition-body">
        <p className="mono-label">
          {audition.category?.replace(/-/g, ' ')} · {audition.country}
        </p>
        <h3>
          <Link to={`/auditions/${audition.slug}`}>{audition.title}</Link>
        </h3>
        <p className="muted">{audition.description?.slice(0, 130)}{audition.description?.length > 130 ? '…' : ''}</p>
        <div className="audition-meta">
          <span>Closes {formatDate(audition.closingDate)}</span>
          {audition.isOpen && audition.daysLeft !== null ? <span>{audition.daysLeft} days left</span> : null}
        </div>
      </div>
    </article>
  );
}

export default function Home() {
  const { settings, sections, section, isVisible, loading } = useSite();
  const [data, setData] = useState({ auditions: [], artists: [], news: [], notices: [] });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      api('/auditions?status=open').catch(() => ({ auditions: [] })),
      api('/artists').catch(() => ({ artists: [] })),
      api('/news?type=news').catch(() => ({ articles: [] })),
      api('/news?type=notice').catch(() => ({ articles: [] })),
    ]).then(([auditions, artists, news, notices]) => {
      if (!active) return;
      setData({
        auditions: auditions.auditions || [],
        artists: artists.artists || [],
        news: (news.articles || []).slice(0, 3),
        notices: (notices.articles || []).slice(0, 4),
      });
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const hero = section('hero')?.content || {};
  const about = section('about')?.content || {};
  const featured = section('featured_auditions')?.content || {};
  const artistContent = section('artists')?.content || {};
  const newsContent = section('news')?.content || {};
  const noticeContent = section('announcements')?.content || {};
  const globalContent = section('global')?.content || {};

  if (loading) return <PageLoader label="Loading K-GLOBAL" />;

  return (
    <>
      <SEO title={settings.seo?.title} description={settings.seo?.description} image={settings.seo?.ogImage} />

      {isVisible('hero') ? (
        <section className="hero">
          <div className="hero-media">
            {hero.mediaType === 'video' && hero.videoUrl ? (
              <video src={hero.videoUrl} autoPlay muted loop playsInline poster={hero.mediaUrl} />
            ) : (
              <img src={hero.mediaUrl || '/assets/hero-stage.svg'} alt="" fetchPriority="high" />
            )}
            <div className="hero-veil" />
          </div>
          <div className="shell hero-content">
            <p className="eyebrow">{hero.eyebrow || settings.companyName}</p>
            <h1 className="display">{hero.headline || 'DISCOVER THE NEXT GLOBAL STAR.'}</h1>
            <p className="hero-sub">{hero.description || 'Your Talent. Your Future. Your Global Stage.'}</p>
            <div className="btn-row">
              <Link className="btn btn-light" to="/auditions">
                {hero.primaryCta || 'Explore Auditions'}
              </Link>
              <Link className="btn btn-outline-light" to="/apply">
                {hero.secondaryCta || 'Apply Now'}
              </Link>
            </div>
          </div>
          <div className="hero-meta shell">
            <span className="mono-label">Seoul · Tokyo · Los Angeles · London · Online</span>
            <a href="#featured-auditions" className="hero-scroll">
              Scroll <span aria-hidden="true">↓</span>
            </a>
          </div>
        </section>
      ) : null}

      {isVisible('featured_auditions') ? (
        <section className="section" id="featured-auditions">
          <div className="shell">
            <SectionHead
              subheading={featured.subheading || 'Open calls across the world'}
              heading={featured.heading || 'Featured Auditions'}
              link="/auditions"
              linkLabel="All auditions"
            />
            {!ready ? (
              <PageLoader label="Loading auditions" />
            ) : data.auditions.length ? (
              <div className="grid-3">
                {data.auditions.slice(0, 3).map((audition) => (
                  <AuditionCard key={audition.id} audition={audition} />
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <h3>No open auditions right now</h3>
                <p>New calls are announced on this page and in Notice. Follow the company for the next round.</p>
                <Link className="btn btn-primary" to="/notice">
                  Read announcements
                </Link>
              </div>
            )}
          </div>
        </section>
      ) : null}

      {isVisible('about') ? (
        <section className="section section-alt">
          <div className="shell split">
            <div className="split-media">
              <img src={about.image || '/assets/about-editorial.svg'} alt="K-GLOBAL studio" loading="lazy" />
            </div>
            <div className="split-copy">
              <p className="eyebrow">About K-GLOBAL</p>
              <h2 className="display">{about.heading || 'A global stage for exceptional talent'}</h2>
              <p className="lede">{about.body}</p>
              <div className="stat-row">
                {(about.stats || []).map((stat) => (
                  <div key={stat.label} className="stat-card">
                    <strong>{stat.value}</strong>
                    <span>{stat.label}</span>
                  </div>
                ))}
              </div>
              <Link className="btn btn-ghost" to="/about">
                Company profile
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      {isVisible('artists') ? (
        <section className="section">
          <div className="shell">
            <SectionHead
              subheading={artistContent.subheading}
              heading={artistContent.heading || 'Roster'}
              link="/artists"
            />
            <div className="grid-4">
              {data.artists.slice(0, 4).map((artist) => (
                <article key={artist.id} className="artist-card">
                  <Link to="/artists" className="artist-media">
                    <img src={artist.photo} alt={artist.name} loading="lazy" />
                  </Link>
                  <div className="artist-body">
                    <p className="mono-label">{artist.category}</p>
                    <h3>{artist.name}</h3>
                  </div>
                </article>
              ))}
              {!data.artists.length && ready ? (
                <p className="muted">Artist profiles are being prepared for publication.</p>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {isVisible('news') ? (
        <section className="section section-ink">
          <div className="shell">
            <SectionHead
              subheading={newsContent.subheading}
              heading={newsContent.heading || 'Latest News'}
              link="/news"
            />
            <div className="news-list">
              {data.news.map((article, index) => (
                <article key={article.id} className="news-item">
                  <Link to={`/news/${article.slug}`} className="news-thumb">
                    <img src={article.image} alt="" loading="lazy" />
                  </Link>
                  <div>
                    <p className="mono-label">
                      {index === 0 ? 'Featured' : 'News'} · {formatDate(article.publishedAt)}
                    </p>
                    <h3>
                      <Link to={`/news/${article.slug}`}>{article.title}</Link>
                    </h3>
                    <p>{article.excerpt}</p>
                  </div>
                </article>
              ))}
              {!data.news.length && ready ? <p className="muted">No articles published yet.</p> : null}
            </div>
          </div>
        </section>
      ) : null}

      {isVisible('announcements') ? (
        <section className="section">
          <div className="shell">
            <SectionHead
              subheading={noticeContent.subheading}
              heading={noticeContent.heading || 'Notice'}
              link="/notice"
            />
            <ul className="notice-list">
              {data.notices.map((notice) => (
                <li key={notice.id}>
                  <Link to={`/notice/${notice.slug}`}>
                    <span className="notice-date">{formatDate(notice.publishedAt)}</span>
                    <span className="notice-title">{notice.title}</span>
                    <span aria-hidden="true" className="notice-arrow">
                      →
                    </span>
                  </Link>
                </li>
              ))}
              {!data.notices.length && ready ? <li className="muted">No announcements published yet.</li> : null}
            </ul>
          </div>
        </section>
      ) : null}

      {isVisible('global') ? (
        <section className="section section-alt">
          <div className="shell split split-reverse">
            <div className="split-media">
              <img src="/assets/global-map.svg" alt="Global audition regions" loading="lazy" />
            </div>
            <div className="split-copy">
              <p className="eyebrow">Worldwide</p>
              <h2 className="display">{globalContent.heading || 'Global Opportunities'}</h2>
              <p className="lede">{globalContent.body}</p>
              <ul className="value-list">
                {(globalContent.regions || []).map((region) => (
                  <li key={region.name} className="value-item">
                    <strong>{region.name}</strong>
                    <span>{region.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      ) : null}

      <section className="section contact-band">
        <div className="shell">
          <p className="eyebrow">Contact</p>
          <h2 className="display">Questions about the audition process?</h2>
          <p className="lede">
            Our audition team answers every serious enquiry. Reach us at{' '}
            <a href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}</a>.
          </p>
          <div className="btn-row">
            <Link className="btn btn-primary" to="/contact">
              Contact us
            </Link>
            <Link className="btn btn-outline" to="/apply">
              Start application
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
