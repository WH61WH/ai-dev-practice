import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './Layout.jsx';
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
          <Route path="/items" element={<PlaceholderPage title="備品一覧" />} />
          <Route path="/items/new" element={<PlaceholderPage title="備品登録" />} />
          <Route path="/items/:id" element={<PlaceholderPage title="備品詳細" />} />
          <Route path="/items/:id/edit" element={<PlaceholderPage title="備品編集" />} />
          <Route path="/overdue" element={<PlaceholderPage title="延滞一覧" />} />
          <Route path="/mypage" element={<PlaceholderPage title="マイページ" />} />
          <Route path="*" element={<PlaceholderPage title="ページが見つかりません" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
