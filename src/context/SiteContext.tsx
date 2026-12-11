import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { PublicSiteData } from '../types/osef';

interface SiteContextValue {
  data: PublicSiteData | null;
  loading: boolean;
  error: string | null;
  refreshSiteData: () => Promise<void>;
}

const SiteContext = createContext<SiteContextValue>({
  data: null,
  loading: true,
  error: null,
  refreshSiteData: async () => {},
});

export function SiteProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<PublicSiteData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshSiteData = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch('/api/public/site-data');
      if (!res.ok) {
        throw new Error('Erreur lors du chargement des données institutionnelles.');
      }
      const json = (await res.json()) as PublicSiteData;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réseau.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSiteData();
  }, [refreshSiteData]);

  return (
    <SiteContext.Provider value={{ data, loading, error, refreshSiteData }}>
      {children}
    </SiteContext.Provider>
  );
}

export function useSiteData() {
  return useContext(SiteContext);
}
