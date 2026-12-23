import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";

const DashboardPage = lazy(() => import("../pages/dashboard/DashboardPage"));

export function AppRoutes() {
  return (
    <BrowserRouter>
      <Suspense
        fallback={
          <div className="p-6 text-sm text-slate-600">Memuat modul...</div>
        }
      >
        <Routes>
          <Route path="/" element={<DashboardPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
