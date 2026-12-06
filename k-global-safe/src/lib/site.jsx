import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';

const SiteContext = createContext(null);

const FALLBACK = {
  siteName: 'K-GLOBAL AUDITION',
  companyName: 'K-GLOBAL ENTERTAINMENT',
  logoText: 'K-GLOBAL',
  logoImage: '',
  favicon: '/assets/favicon.svg',
  contactEmail: 'audition@kglobal-ent.com',
  contactPhone: '+82 2 6000 1200',
  address: 'Gangnam-gu, Seoul, Republic of Korea',
  footerNote: '',
  social: {},
  seo: {},
  maintenance: { enabled: false, message: '' },
};

export function SiteProvider({ children }) {
  const [data, setData] = useState({
    settings: FALLBACK,
    sections: [],
    categories: [],
    pages: {},
    oauthProviders: [],
    emailConfigured: false,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const payload = await api('/bootstrap');
      setData({ ...payload, settings: { ...FALLBACK, ...payload.settings } });
      setError('');
      return payload;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const section = useCallback(
    (key) => data.sections.find((s) => s.key === key),
    [data.sections],
  );

  const isVisible = useCallback(
    (key) => {
      const found = data.sections.find((s) => s.key === key);
      return found ? found.visible : true;
    },
    [data.sections],
  );

  const value = useMemo(
    () => ({ ...data, loading, error, refresh, section, isVisible }),
    [data, loading, error, refresh, section, isVisible],
  );

  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export function useSite() {
  const context = useContext(SiteContext);
  if (!context) throw new Error('useSite must be used inside SiteProvider');
  return context;
}
