import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, api } from '../api/client.js';

const STATUS_LABELS = {
  available: '貸出可能',
  lent: '貸出中',
  retired: '廃棄済み',
};

export default function ItemsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;

    async function fetchItems() {
      setLoading(true);
      setErrorMessage('');
      try {
        const data = await api.get('/api/items');
        if (!active) return;
        setItems(Array.isArray(data?.items) ? data.items : []);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError) {
          if (err.status === 401) {
            navigate('/login', { replace: true });
            return;
          }
          if (err.status === 403 || err.status === 409) {
            setErrorMessage(err.message);
            return;
          }
        }
        setErrorMessage('エラーが発生しました。時間をおいて再度お試しください');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    fetchItems();
    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <section className="page-card">
      <div className="page-header">
        <h1>備品一覧</h1>
        <Link to="/items/new" className="btn btn-primary">
          備品登録
        </Link>
      </div>

      {errorMessage && (
        <div className="alert alert-error" role="alert">
          {errorMessage}
        </div>
      )}

      {loading ? (
        <p className="loading-text" role="status">
          読み込み中...
        </p>
      ) : !errorMessage && items.length === 0 ? (
        <p className="empty-text">登録されている備品はありません。</p>
      ) : !errorMessage ? (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>備品コード</th>
                <th>備品名</th>
                <th>カテゴリ</th>
                <th>状態</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>{item.code}</td>
                  <td>
                    <Link to={`/items/${item.id}`} className="table-link">
                      {item.name}
                    </Link>
                  </td>
                  <td>{item.category_name}</td>
                  <td>
                    <span className={`status-badge status-${item.status}`}>
                      {STATUS_LABELS[item.status] || item.status}
                    </span>
                  </td>
                  <td className="table-actions">
                    <Link to={`/items/${item.id}`} className="btn btn-secondary btn-sm">
                      詳細
                    </Link>
                    {item.status !== 'retired' && (
                      <Link to={`/items/${item.id}/edit`} className="btn btn-secondary btn-sm">
                        編集
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
