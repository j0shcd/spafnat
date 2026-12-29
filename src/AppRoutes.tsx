import { lazy, Suspense } from "react";
import { Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import Historique from "./pages/Historique";
import Congres from "./pages/Congres";
import Concours from "./pages/Concours";
import Revue from "./pages/Revue";
import Delegations from "./pages/Delegations";
import NotFound from "./pages/NotFound";
import Layout from "./components/Layout";
import AdminDashboard from "./pages/admin/AdminDashboard";
import { AuthProvider } from "./contexts/AuthContext";
import { RequireAuth } from "./components/admin/RequireAuth";
import { AdminLayout } from "./components/admin/AdminLayout";

// A deployment can retire a chunk while an administrator still has the site open.
function lazyAdmin(load: () => Promise<{ default: React.ComponentType }>) {
  return lazy(() => load().catch(() => ({
    default: () => (
      <div role="alert" className="p-6 text-center">
        <button className="underline" onClick={() => window.location.reload()}>
          Une erreur s&apos;est produite. Veuillez réessayer.
        </button>
      </div>
    ),
  })));
}

const AdminLogin = lazyAdmin(() => import("./pages/admin/AdminLogin"));
const AdminAssociation = lazyAdmin(() => import("./pages/admin/AdminAssociation"));
const AdminDocuments = lazyAdmin(() => import("./pages/admin/AdminDocuments"));
const AdminPhotos = lazyAdmin(() => import("./pages/admin/AdminPhotos"));
const AdminConcours = lazyAdmin(() => import("./pages/admin/AdminConcours"));
const AdminGuide = lazyAdmin(() => import("./pages/admin/AdminGuide"));
const AdminDelegations = lazyAdmin(() => import("./pages/admin/AdminDelegations"));

/**
 * Application routes - separated from App.tsx for easier testing.
 * This component defines all routes without the router wrapper,
 * allowing it to be used with different routers (BrowserRouter for production,
 * MemoryRouter for tests).
 *
 * Admin routes are outside the public Layout to use a separate AdminLayout.
 */
export const AppRoutes = () => (
  <Routes>
    {/* Admin routes — no public Layout, AuthProvider scoped to admin */}
    <Route path="/admin/login" element={
      <AuthProvider>
        <Suspense fallback={null}>
          <AdminLogin />
        </Suspense>
      </AuthProvider>
    } />
    <Route
      path="/admin"
      element={
        <AuthProvider>
          <RequireAuth />
        </AuthProvider>
      }
    >
      <Route element={<AdminLayout />}>
        <Route index element={<AdminDashboard />} />
        <Route path="informations" element={<AdminAssociation />} />
        <Route path="documents" element={<AdminDocuments />} />
        <Route path="concours" element={<AdminConcours />} />
        <Route path="photos" element={<AdminPhotos />} />
        <Route path="delegations" element={<AdminDelegations />} />
        <Route path="guide" element={<AdminGuide />} />
      </Route>
    </Route>

    {/* Public routes — inside Layout */}
    <Route element={<Layout />}>
      <Route path="/" element={<Index />} />
      <Route path="/historique" element={<Historique />} />
      <Route path="/congres" element={<Congres />} />
      <Route path="/concours" element={<Concours />} />
      <Route path="/revue" element={<Revue />} />
      <Route path="/delegations" element={<Delegations />} />
      {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
      <Route path="*" element={<NotFound />} />
    </Route>
  </Routes>
);
