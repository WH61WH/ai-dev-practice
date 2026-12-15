import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, api } from '../api/client.js';
import ItemForm from '../components/ItemForm.jsx';

export default function ItemEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleUnauthorized = useCallback(() => {
    navigate('/login', { replace: true });
  }, [navigate]);

  useEffect(() => {
    let active = true;

    async function fetchItem() {
      setLoading(true);
      setNotFound(false);
      setErrorMessage('');
      try {
        const data = await api.get(`/api/items/${id}`);
        if (!active) return;
        setItem(data?.item || null);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError) {
          if (err.status === 401) {
            handleUnauthorized();
            return;
          }
          if (err.status === 404) {
            setNotFound(true);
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

    fetchItem();
    return () => {
      active = false;
    };
  }, [id, handleUnauthorized]);

  async function handleSubmit(payload) {
    await api.put(`/api/items/${id}`, payload);
    navigate(`/items/${id}`);
  }

  if (loading) {
    return (
      <section className="page-card">
        <h1>備品編集</h1>
        <p className="loading-text" role="status">
          読み込み中...
        </p>
      </section>
    );
  }

  if (notFound) {
    return (
      <section className="page-card not-found-box" role="alert">
        <h1>該当データなし（404）</h1>
        <p>指定された備品は存在しません</p>
        <div className="page-actions">
          <Link to="/items" className="btn btn-secondary">
            備品一覧に戻る
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="page-card">
      <div className="page-header">
        <h1>備品編集</h1>
      </div>

      {errorMessage && (
        <div className="alert alert-error" role="alert">
          {errorMessage}
        </div>
      )}

      {item && (
        <ItemForm
          mode="edit"
          initialValues={item}
          onSubmit={handleSubmit}
          cancelTo={`/items/${id}`}
          onUnauthorized={handleUnauthorized}
        />
      )}
    </section>
  );
}
