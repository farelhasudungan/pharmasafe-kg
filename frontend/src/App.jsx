import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import AnalysisDetailPage from './pages/AnalysisDetailPage'
import AnalysisPage from './pages/AnalysisPage'
import CheckerPage from './pages/CheckerPage'
import FormularyPage from './pages/FormularyPage'
import HomePage from './pages/HomePage'
import QueuePage from './pages/QueuePage'
import ReviewPage from './pages/ReviewPage'
import StockPage from './pages/StockPage'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="verifikasi" element={<QueuePage />} />
        <Route path="verifikasi/:visitId" element={<ReviewPage />} />
        <Route path="cek-interaksi" element={<CheckerPage />} />
        <Route path="stok" element={<StockPage />} />
        <Route path="formularium" element={<FormularyPage />} />
        <Route path="analisis" element={<AnalysisPage />} />
        <Route path="analisis/:id" element={<AnalysisDetailPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
