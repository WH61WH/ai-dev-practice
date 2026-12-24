import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../api/client.js';

export default function MyPage({ user }) {
  const [loans, setLoans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setErrorMessage('');
      try {
        const data = await api.get('/api/me/loans');
        if (active) {
          setLoans(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        if (active) {
          setErrorMessage(
            err instanceof ApiError
              ? err.message
              : 'エラーが発生しました。時間をおいて再度お試しください'
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="page-card">
      <div className="page-header">
        <h1>マイページ</h1>
        <div className="page-actions">
          <Link to="/items" className="btn btn-secondary">
            備品一覧へ
          </Link>
        </div>
      </div>

      {user && (
        <p style={{ marginBottom: '1rem' }}>
          {user.name || user.email} さん（{user.department || '部署未設定'}）の貸出中一覧
        </p>
      )}

      {errorMessage && (
        <p className="error-banner" role="alert">
          {errorMessage}
        </p>
      )}

      {loading ? (
        <p className="loading-text">読み込み中...</p>
      ) : loans.length === 0 ? (
        <p className="empty-text">現在借りている備品はありません。</p>
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>備品コード</th>
                <th>備品名</th>
                <th>カテゴリ</th>
                <th>貸出日</th>
                <th>返却予定日</th>
              </tr>
            </thead>
            <tbody>
              {loans.map((loan) => (
                <tr key={loan.id}>
                  <td>
                    <Link to={`/items/${loan.item_id}`}>{loan.item_code}</Link>
                  </td>
                  <td>{loan.item_name || '（名称未設定）'}</td>
                  <td>{loan.category_name}</td>
                  <td>{loan.lent_at ? loan.lent_at.slice(0, 10) : '-'}</td>
                  <td>{loan.due_date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
