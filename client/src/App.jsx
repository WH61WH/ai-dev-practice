import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './api/client.js';
import Layout from './Layout.jsx';
import LoginPage from './pages/LoginPage.jsx';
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
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function fetchMe() {
      try {
        const me = await api.get('/api/auth/me');
        if (active) {
          setUser(me);
        }
      } catch {
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setAuthLoading(false);
        }
      }
    }

    fetchMe();
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    try {
      await api.post('/api/auth/logout');
    } catch {
      // セッション切れ等でもクライアント側はログアウト状態にする
    } finally {
      setUser(null);
    }
  }

  if (authLoading) {
    return (
      <div className="app-shell">
        <main className="app-main">
          <p className="loading-text">読み込み中...</p>
        </main>
      </div>
    );
  }

  const isAdmin = user?.role === 'admin';

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={user ? <Navigate to="/items" replace /> : <LoginPage onLogin={setUser} />}
        />

        <Route
          element={
            user ? (
              <Layout user={user} onLogout={handleLogout} />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        >
          <Route path="/" element={<Navigate to="/items" replace />} />
          <Route path="/items" element={<ItemsPage />} />
          <Route
            path="/items/new"
            element={isAdmin ? <ItemNewPage /> : <Navigate to="/items" replace />}
          />
          <Route path="/items/:id" element={<ItemDetailPage user={user} />} />
          <Route
            path="/items/:id/edit"
            element={isAdmin ? <ItemEditPage /> : <Navigate to="/items" replace />}
          />
          <Route
            path="/overdue"
            element={isAdmin ? <OverduePage /> : <Navigate to="/items" replace />}
          />
          <Route path="/mypage" element={<MyPage user={user} />} />
          <Route path="*" element={<PlaceholderPage title="ページが見つかりません" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
