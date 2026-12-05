import { Link, NavLink, Outlet } from 'react-router-dom';

/**
 * 共通ヘッダー・レイアウト（基本設計書 4章に準拠）
 *
 * @param {{ user?: { name: string, role: 'admin' | 'user' } | null, onLogout?: () => void }} props
 */
export default function Layout({ user = null, onLogout }) {
  const isAdmin = user?.role === 'admin';

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <Link to="/items" className="app-title">
            備品貸出管理システム
          </Link>

          <nav className="app-nav" aria-label="メインメニュー">
            <NavLink to="/items" className="nav-link">
              備品一覧
            </NavLink>
            <NavLink to="/mypage" className="nav-link">
              マイページ
            </NavLink>
            {isAdmin && (
              <>
                <NavLink to="/items/new" className="nav-link">
                  備品登録
                </NavLink>
                <NavLink to="/overdue" className="nav-link">
                  延滞一覧
                </NavLink>
              </>
            )}
          </nav>

          <div className="app-user-area">
            <span className="user-name">{user ? `${user.name} さん` : '未ログイン'}</span>
            {user ? (
              <button type="button" className="logout-button" onClick={onLogout}>
                ログアウト
              </button>
            ) : (
              <Link to="/login" className="nav-link">
                ログイン
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
