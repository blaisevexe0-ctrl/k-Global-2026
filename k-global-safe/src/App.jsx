import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import { ToastProvider } from './components/UI.jsx';
import Home from './pages/Home.jsx';
import About from './pages/About.jsx';
import Auditions from './pages/Auditions.jsx';
import AuditionDetail from './pages/AuditionDetail.jsx';
import Artists from './pages/Artists.jsx';
import NewsList from './pages/NewsList.jsx';
import NewsDetail from './pages/NewsDetail.jsx';
import Contact from './pages/Contact.jsx';
import Apply from './pages/Apply.jsx';
import Login from './pages/auth/Login.jsx';
import Register from './pages/auth/Register.jsx';
import ForgotPassword from './pages/auth/ForgotPassword.jsx';
import ResetPassword from './pages/auth/ResetPassword.jsx';
import VerifyEmail from './pages/auth/VerifyEmail.jsx';
import RequireAuth from './pages/auth/RequireAuth.jsx';
import DashboardLayout from './pages/dashboard/DashboardLayout.jsx';
import DashboardHome from './pages/dashboard/DashboardHome.jsx';
import DashboardApplications from './pages/dashboard/DashboardApplications.jsx';
import DashboardApplicationDetail from './pages/dashboard/DashboardApplicationDetail.jsx';
import DashboardProfile from './pages/dashboard/DashboardProfile.jsx';
import DashboardSettings from './pages/dashboard/DashboardSettings.jsx';
import DashboardNotifications from './pages/dashboard/DashboardNotifications.jsx';
import AdminLayout from './pages/admin/AdminLayout.jsx';
import AdminOverview from './pages/admin/AdminOverview.jsx';
import AdminHomepage from './pages/admin/AdminHomepage.jsx';
import AdminPages from './pages/admin/AdminPages.jsx';
import AdminAuditions from './pages/admin/AdminAuditions.jsx';
import AdminApplications from './pages/admin/AdminApplications.jsx';
import AdminApplicationDetail from './pages/admin/AdminApplicationDetail.jsx';
import AdminArtists from './pages/admin/AdminArtists.jsx';
import AdminNews from './pages/admin/AdminNews.jsx';
import AdminUsers from './pages/admin/AdminUsers.jsx';
import AdminMedia from './pages/admin/AdminMedia.jsx';
import AdminContact from './pages/admin/AdminContact.jsx';
import AdminFaqs from './pages/admin/AdminFaqs.jsx';
import AdminSettings from './pages/admin/AdminSettings.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="about" element={<About />} />
          <Route path="auditions" element={<Auditions />} />
          <Route path="auditions/:slug" element={<AuditionDetail />} />
          <Route path="artists" element={<Artists />} />
          <Route path="news" element={<NewsList type="news" />} />
          <Route path="news/:slug" element={<NewsDetail type="news" />} />
          <Route path="notice" element={<NewsList type="notice" />} />
          <Route path="notice/:slug" element={<NewsDetail type="notice" />} />
          <Route path="contact" element={<Contact />} />
          <Route path="apply" element={<Apply />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="forgot-password" element={<ForgotPassword />} />
          <Route path="reset-password" element={<ResetPassword />} />
          <Route path="verify-email" element={<VerifyEmail />} />

          <Route
            path="dashboard"
            element={
              <RequireAuth>
                <DashboardLayout />
              </RequireAuth>
            }
          >
            <Route index element={<DashboardHome />} />
            <Route path="applications" element={<DashboardApplications />} />
            <Route path="applications/:id" element={<DashboardApplicationDetail />} />
            <Route path="profile" element={<DashboardProfile />} />
            <Route path="settings" element={<DashboardSettings />} />
            <Route path="notifications" element={<DashboardNotifications />} />
          </Route>

          <Route
            path="admin"
            element={
              <RequireAuth admin>
                <AdminLayout />
              </RequireAuth>
            }
          >
            <Route index element={<AdminOverview />} />
            <Route path="homepage" element={<AdminHomepage />} />
            <Route path="pages" element={<AdminPages />} />
            <Route path="auditions" element={<AdminAuditions />} />
            <Route path="applications" element={<AdminApplications />} />
            <Route path="applications/:id" element={<AdminApplicationDetail />} />
            <Route path="artists" element={<AdminArtists />} />
            <Route path="news" element={<AdminNews />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="media" element={<AdminMedia />} />
            <Route path="contact" element={<AdminContact />} />
            <Route path="faqs" element={<AdminFaqs />} />
            <Route path="settings" element={<AdminSettings />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </ToastProvider>
  );
}
