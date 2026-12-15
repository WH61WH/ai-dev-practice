import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import ItemForm from '../components/ItemForm.jsx';

export default function ItemNewPage() {
  const navigate = useNavigate();

  const handleUnauthorized = useCallback(() => {
    navigate('/login', { replace: true });
  }, [navigate]);

  async function handleSubmit(payload) {
    const data = await api.post('/api/items', payload);
    const createdId = data?.item?.id;
    navigate(createdId ? `/items/${createdId}` : '/items');
  }

  return (
    <section className="page-card">
      <div className="page-header">
        <h1>備品登録</h1>
      </div>

      <ItemForm
        mode="create"
        onSubmit={handleSubmit}
        cancelTo="/items"
        onUnauthorized={handleUnauthorized}
      />
    </section>
  );
}
