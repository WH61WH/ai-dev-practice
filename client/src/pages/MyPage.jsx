import { Link, useSearchParams } from 'react-router-dom';

export default function MyPage() {
  const [searchParams] = useSearchParams();
  const userId = searchParams.get('userId');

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

      <p>
        {userId
          ? `社員ID: ${userId} のマイページ（仮実装）です。`
          : 'URL に ?userId=... を指定してください（仮実装）。'}
      </p>
      <p className="loading-text">
        ※ 自分の貸出一覧表示（/api/me/loans）は E フェーズで実装予定です。
      </p>
    </section>
  );
}
