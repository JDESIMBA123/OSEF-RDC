import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { SiteProvider } from './context/SiteContext';
import { AboutPage } from './pages/AboutPage';
import { ArticleDetailPage } from './pages/ArticleDetailPage';
import { ContactPage } from './pages/ContactPage';
import { DomainDetailPage } from './pages/DomainDetailPage';
import { DomainsPage } from './pages/DomainsPage';
import { DonatePage } from './pages/DonatePage';
import { GalleryPage } from './pages/GalleryPage';
import { HomePage } from './pages/HomePage';
import { NewsletterUnsubscribePage } from './pages/NewsletterUnsubscribePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PartnersPage } from './pages/PartnersPage';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { PublicationsPage } from './pages/PublicationsPage';
import { ZonesPage } from './pages/ZonesPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';

function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  return null;
}

export default function App() {
  return (
    <SiteProvider>
      <AdminAuthProvider>
        <BrowserRouter>
          <ScrollToTop />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/a-propos" element={<AboutPage />} />
            <Route path="/domaines-intervention" element={<DomainsPage />} />
            <Route path="/domaines-intervention/:slug" element={<DomainDetailPage />} />
            <Route path="/projets" element={<ProjectsPage />} />
            <Route path="/projets/:slug" element={<ProjectDetailPage />} />
            <Route path="/publications" element={<PublicationsPage />} />
            <Route path="/publications/:slug" element={<ArticleDetailPage />} />
            <Route path="/partenaires" element={<PartnersPage />} />
            <Route path="/galerie" element={<GalleryPage />} />
            <Route path="/zones-intervention" element={<ZonesPage />} />
            <Route path="/faire-un-don" element={<DonatePage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/newsletter/desinscription" element={<NewsletterUnsubscribePage />} />
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
      </AdminAuthProvider>
    </SiteProvider>
  );
}
