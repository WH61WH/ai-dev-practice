import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, api } from '../api/client.js';

export default function OverduePage() {
  const navigate = useNavigate();
  const [loans, setLoans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;

    async function fetchOverdueLoans() {
      setLoading(true);
      setErrorMessage('');
      try {
        const data = await api.get('/api/loans/overdue');
        if (!active) return;
        setLoans(Array.isArray(data?.loans) ? data.loans : []);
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

    fetchOverdueLoans();
    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <section className="page-card">
      <div className="page-header">
        <h1>延滞一覧</h1>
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
      ) : !errorMessage && loans.length === 0 ? (
        <p className="empty-text">延滞中の貸出はありません。</p>
      ) : !errorMessage ? (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>備品コード</th>
                <th>備品名</th>
                <th>社員名</th>
                <th>部署</th>
                <th>返却予定日</th>
                <th>延滞日数</th>
              </tr>
            </thead>
            <tbody>
              {loans.map((loan) => (
                <tr key={loan.id}>
                  <td>{loan.item_code}</td>
                  <td>
                    <Link to={`/items/${loan.item_id}`} className="table-link">
                      {loan.item_name}
                    </Link>
                  </td>
                  <td>{loan.user_name}</td>
                  <td>{loan.department}</td>
                  <td>{loan.due_date}</td>
                  <td>{loan.overdue_days} 日</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
