import { lazy } from 'react';
import { Route } from 'react-router-dom';

const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })));
const ServicesPage = lazy(() =>
  import('./pages/ServicesPage').then((m) => ({ default: m.ServicesPage })),
);
const DoctorsPage = lazy(() =>
  import('./pages/DoctorsPage').then((m) => ({ default: m.DoctorsPage })),
);
const DoctorDetailPage = lazy(() =>
  import('./pages/DoctorDetailPage').then((m) => ({ default: m.DoctorDetailPage })),
);
const BranchesPage = lazy(() =>
  import('./pages/BranchesPage').then((m) => ({ default: m.BranchesPage })),
);
const BookingPage = lazy(() =>
  import('./pages/BookingPage').then((m) => ({ default: m.BookingPage })),
);
const ChatPage = lazy(() => import('./pages/ChatPage').then((m) => ({ default: m.ChatPage })));
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const ForgotPasswordPage = lazy(() =>
  import('./pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
);
const PrivacyPage = lazy(() =>
  import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage })),
);
const PublicPaymentPage = lazy(() =>
  import('./pages/PublicPaymentPage').then((m) => ({ default: m.PublicPaymentPage })),
);

export function publicRoutes() {
  return [
    <Route key="home" path="/" element={<HomePage />} />,
    <Route key="services" path="/services" element={<ServicesPage />} />,
    <Route key="branches" path="/branches" element={<BranchesPage />} />,
    <Route key="doctors" path="/doctors" element={<DoctorsPage />} />,
    <Route key="doctor-detail" path="/doctors/:id" element={<DoctorDetailPage />} />,
    <Route key="booking" path="/booking" element={<BookingPage />} />,
    <Route key="chat" path="/chat" element={<ChatPage />} />,
    <Route key="login" path="/login" element={<LoginPage />} />,
    <Route key="register" path="/register" element={<RegisterPage />} />,
    <Route key="forgot-password" path="/forgot-password" element={<ForgotPasswordPage />} />,
    <Route key="privacy" path="/privacy" element={<PrivacyPage />} />,
    <Route key="public-payment" path="/pay/:code" element={<PublicPaymentPage />} />,
  ];
}
