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
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [keywordInput, setKeywordInput] = useState('');
  const [categoryInput, setCategoryInput] = useState('');
  const [statusInput, setStatusInput] = useState('');

  const [query, setQuery] = useState({
    keyword: '',
    category_id: '',
    status: '',
    page: 1,
  });
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  useEffect(() => {
    let active = true;

    async function fetchCategories() {
      try {
        const data = await api.get('/api/categories');
        if (!active) return;
        setCategories(Array.isArray(data?.categories) ? data.categories : []);
      } catch {
        // カテゴリ取得失敗時は選択肢なしのまま続行
      }
    }

    fetchCategories();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function fetchItems() {
      setLoading(true);
      setErrorMessage('');
      try {
        const params = new URLSearchParams();
        if (query.keyword.trim() !== '') {
          params.set('keyword', query.keyword.trim());
        }
        if (query.category_id !== '') {
          params.set('category_id', query.category_id);
        }
        if (query.status !== '') {
          params.set('status', query.status);
        }
        params.set('page', String(query.page));

        const data = await api.get(`/api/items?${params.toString()}`);
        if (!active) return;
        setItems(Array.isArray(data?.items) ? data.items : []);
        setTotal(typeof data?.total === 'number' ? data.total : 0);
        setTotalPages(typeof data?.total_pages === 'number' ? data.total_pages : 0);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError) {
          if (err.status === 401) {
            navigate('/login', { replace: true });
            return;
          }
          if (err.status === 400 || err.status === 403 || err.status === 409) {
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
  }, [navigate, query]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    setQuery({
      keyword: keywordInput,
      category_id: categoryInput,
      status: statusInput,
      page: 1,
    });
  }

  function handleClear() {
    setKeywordInput('');
    setCategoryInput('');
    setStatusInput('');
    setQuery({
      keyword: '',
      category_id: '',
      status: '',
      page: 1,
    });
  }

  function handlePageChange(nextPage) {
    setQuery((prev) => ({
      ...prev,
      page: nextPage,
    }));
  }

  return (
    <section className="page-card">
      <div className="page-header">
        <h1>備品一覧</h1>
        <Link to="/items/new" className="btn btn-primary">
          備品登録
        </Link>
      </div>

      <form className="search-form" onSubmit={handleSearchSubmit}>
        <div className="search-form-row">
          <input
            type="text"
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            placeholder="備品名・備品コード・保管場所で検索"
            aria-label="キーワード"
          />
          <select
            value={categoryInput}
            onChange={(e) => setCategoryInput(e.target.value)}
            aria-label="カテゴリ"
          >
            <option value="">すべてのカテゴリ</option>
            {categories.map((cat) => (
              <option key={cat.id} value={String(cat.id)}>
                {cat.name}
              </option>
            ))}
          </select>
          <select
            value={statusInput}
            onChange={(e) => setStatusInput(e.target.value)}
            aria-label="状態"
          >
            <option value="">廃棄済みを除く</option>
            <option value="available">貸出可能</option>
            <option value="lent">貸出中</option>
            <option value="retired">廃棄済み</option>
          </select>
          <button type="submit" className="btn btn-primary">
            検索
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleClear}>
            クリア
          </button>
        </div>
      </form>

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
        <p className="empty-text">該当する備品はありません。</p>
      ) : !errorMessage ? (
        <>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>備品コード</th>
                  <th>備品名</th>
                  <th>カテゴリ</th>
                  <th>保管場所</th>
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
                    <td>{item.location || '-'}</td>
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

          <div className="pagination">
            <span className="pagination-info">
              全 {total} 件（{query.page} / {Math.max(totalPages, 1)} ページ）
            </span>
            {totalPages > 1 && (
              <div className="pagination-controls">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={query.page <= 1}
                  onClick={() => handlePageChange(query.page - 1)}
                >
                  前へ
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={query.page >= totalPages}
                  onClick={() => handlePageChange(query.page + 1)}
                >
                  次へ
                </button>
              </div>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
}
