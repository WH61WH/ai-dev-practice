import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './Layout.jsx';
import ItemsPage from './pages/ItemsPage.jsx';
import ItemDetailPage from './pages/ItemDetailPage.jsx';
import ItemNewPage from './pages/ItemNewPage.jsx';
import ItemEditPage from './pages/ItemEditPage.jsx';
import OverduePage from './pages/OverduePage.jsx';
import MyPage from './pages/MyPage.jsx';
import './App.css';

function PlaceholderPage({ title }) {
  return (
    <section className="placeholder-page">
      <h1>{title}</h1>
      <p>未実装</p>
    </section>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<PlaceholderPage title="ログイン" />} />

        <Route element={<Layout />}>
          <Route path="/" element={<Navigate to="/items" replace />} />
          <Route path="/items" element={<ItemsPage />} />
          <Route path="/items/new" element={<ItemNewPage />} />
          <Route path="/items/:id" element={<ItemDetailPage />} />
          <Route path="/items/:id/edit" element={<ItemEditPage />} />
          <Route path="/overdue" element={<OverduePage />} />
          <Route path="/mypage" element={<MyPage />} />
          <Route path="*" element={<PlaceholderPage title="ページが見つかりません" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
