import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, api } from '../api/client.js';

const STATUS_LABELS = {
  available: '貸出可能',
  lent: '貸出中',
  retired: '廃棄済み',
};

export default function ItemDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [deleting, setDeleting] = useState(false);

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
            navigate('/login', { replace: true });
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
  }, [id, navigate]);

  async function handleRetire() {
    if (!window.confirm('この備品を廃棄しますか？')) {
      return;
    }

    setErrorMessage('');
    setDeleting(true);
    try {
      await api.del(`/api/items/${id}`);
      navigate('/items');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          navigate('/login', { replace: true });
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
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <section className="page-card">
        <h1>備品詳細</h1>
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
        <h1>備品詳細</h1>
        <div className="page-actions">
          <Link to="/items" className="btn btn-secondary">
            一覧に戻る
          </Link>
          {item && item.status !== 'retired' && (
            <>
              <Link to={`/items/${item.id}/edit`} className="btn btn-primary">
                編集
              </Link>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleRetire}
                disabled={deleting}
              >
                {deleting ? '廃棄中...' : '廃棄'}
              </button>
            </>
          )}
        </div>
      </div>

      {errorMessage && (
        <div className="alert alert-error" role="alert">
          {errorMessage}
        </div>
      )}

      {item && (
        <dl className="detail-list">
          <div className="detail-row">
            <dt>備品コード</dt>
            <dd>{item.code}</dd>
          </div>
          <div className="detail-row">
            <dt>備品名</dt>
            <dd>{item.name}</dd>
          </div>
          <div className="detail-row">
            <dt>カテゴリ</dt>
            <dd>{item.category_name}</dd>
          </div>
          <div className="detail-row">
            <dt>状態</dt>
            <dd>
              <span className={`status-badge status-${item.status}`}>
                {STATUS_LABELS[item.status] || item.status}
              </span>
            </dd>
          </div>
          {item.status === 'lent' && (
            <>
              <div className="detail-row">
                <dt>借用者</dt>
                <dd>{item.borrower_name || '-'}</dd>
              </div>
              <div className="detail-row">
                <dt>返却予定日</dt>
                <dd>{item.due_date || '-'}</dd>
              </div>
            </>
          )}
          <div className="detail-row">
            <dt>備考</dt>
            <dd>{item.note || '-'}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}
