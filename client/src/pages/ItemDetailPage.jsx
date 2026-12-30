import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, api } from '../api/client.js';

const STATUS_LABELS = {
  available: '貸出可能',
  lent: '貸出中',
  retired: '廃棄済み',
};

function getJstTodayYmd() {
  const now = new Date();
  const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return jst.toISOString().slice(0, 10);
}

function addDaysYmd(ymd, days) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export default function ItemDetailPage({ user }) {
  const isAdmin = user?.role === 'admin';
  const { id } = useParams();
  const navigate = useNavigate();
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [deleting, setDeleting] = useState(false);

  const todayJst = getJstTodayYmd();
  const minDueDate = addDaysYmd(todayJst, 1);
  const maxDueDate = addDaysYmd(todayJst, 14);

  const [loanUserId, setLoanUserId] = useState('');
  const [loanDueDate, setLoanDueDate] = useState(addDaysYmd(todayJst, 7));
  const [loanFieldErrors, setLoanFieldErrors] = useState({});
  const [lending, setLending] = useState(false);
  const [returning, setReturning] = useState(false);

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

  async function reloadItem() {
    const data = await api.get(`/api/items/${id}`);
    setItem(data?.item || null);
  }

  async function handleLend(e) {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const nextFieldErrors = {};
    const parsedUserId = Number(loanUserId);
    if (!loanUserId || !Number.isInteger(parsedUserId) || parsedUserId <= 0) {
      nextFieldErrors.user_id = '備品と社員を指定してください';
    }
    if (!loanDueDate || loanDueDate < minDueDate || loanDueDate > maxDueDate) {
      nextFieldErrors.due_date = '返却予定日は翌日から14日後までの日付を指定してください';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setLoanFieldErrors(nextFieldErrors);
      return;
    }

    setLoanFieldErrors({});
    setLending(true);
    try {
      await api.post('/api/loans', {
        item_id: item.id,
        user_id: parsedUserId,
        due_date: loanDueDate,
      });
      await reloadItem();
      setSuccessMessage('貸出を登録しました');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 400 && Array.isArray(err.details)) {
          const map = {};
          for (const d of err.details) {
            if (d.field) map[d.field] = d.message;
          }
          setLoanFieldErrors(map);
          return;
        }
        if (err.status === 401) {
          navigate('/login', { replace: true });
          return;
        }
        if (err.status === 404) {
          setErrorMessage(err.message);
          return;
        }
        if (err.status === 403 || err.status === 409) {
          setErrorMessage(err.message);
          return;
        }
      }
      setErrorMessage('エラーが発生しました。時間をおいて再度お試しください');
    } finally {
      setLending(false);
    }
  }

  async function handleReturn() {
    if (!item?.loan_id) return;
    setErrorMessage('');
    setSuccessMessage('');
    setReturning(true);
    try {
      await api.post(`/api/loans/${item.loan_id}/return`);
      await reloadItem();
      setSuccessMessage('返却を登録しました');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          navigate('/login', { replace: true });
          return;
        }
        if (err.status === 404) {
          setErrorMessage(err.message);
          return;
        }
        if (err.status === 403 || err.status === 409) {
          setErrorMessage(err.message);
          return;
        }
      }
      setErrorMessage('エラーが発生しました。時間をおいて再度お試しください');
    } finally {
      setReturning(false);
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
          {isAdmin && item && item.status !== 'retired' && (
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

      {successMessage && (
        <div className="alert alert-success" role="status">
          {successMessage}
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
            <dt>保管場所</dt>
            <dd>{item.location || '-'}</dd>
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

      {isAdmin && item && item.status === 'available' && (
        <section className="loan-action-section" aria-label="貸出登録">
          <h2>この備品を貸し出す</h2>
          <form className="item-form" onSubmit={handleLend} noValidate>
            <div className="form-group">
              <label htmlFor="loan-user-id">借りる社員（社員ID）</label>
              <input
                id="loan-user-id"
                type="number"
                min="1"
                step="1"
                value={loanUserId}
                onChange={(e) => setLoanUserId(e.target.value)}
                placeholder="例: 1"
              />
              {loanFieldErrors.user_id && (
                <p className="field-error" role="alert">
                  {loanFieldErrors.user_id}
                </p>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="loan-due-date">返却予定日</label>
              <input
                id="loan-due-date"
                type="date"
                min={minDueDate}
                max={maxDueDate}
                value={loanDueDate}
                onChange={(e) => setLoanDueDate(e.target.value)}
              />
              {loanFieldErrors.due_date && (
                <p className="field-error" role="alert">
                  {loanFieldErrors.due_date}
                </p>
              )}
            </div>

            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={lending}>
                {lending ? '貸出処理中...' : '貸し出す'}
              </button>
            </div>
          </form>
        </section>
      )}

      {isAdmin && item && item.status === 'lent' && item.loan_id && (
        <section className="loan-action-section" aria-label="返却操作">
          <h2>返却処理</h2>
          <div className="form-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleReturn}
              disabled={returning}
            >
              {returning ? '返却処理中...' : '返却する'}
            </button>
          </div>
        </section>
      )}
    </section>
  );
}
