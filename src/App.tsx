import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { DataProvider } from "./lib/DataContext";
import { Layout } from "./components/Layout";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { MapPage } from "./pages/MapPage";
import { AnalyzePage } from "./pages/AnalyzePage";
import { SuggestPage } from "./pages/SuggestPage";

export default function App() {
  return (
    <ErrorBoundary>
      <DataProvider>
        <HashRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<MapPage />} />
              <Route path="analyze" element={<AnalyzePage />} />
              <Route path="suggest" element={<SuggestPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </HashRouter>
      </DataProvider>
    </ErrorBoundary>
  );
}
