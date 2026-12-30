import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, api } from '../api/client.js';

function validateForm(values, isCreate) {
  const errors = {};

  if (isCreate) {
    if (!/^[A-Z]{2,4}-[0-9]{4}$/.test(values.code)) {
      errors.code = '備品コードは「英大文字2〜4文字-数字4桁」で入力してください';
    }
  }

  const trimmedName = values.name.trim();
  if (trimmedName.length < 1 || trimmedName.length > 50) {
    errors.name = '備品名は1〜50文字で入力してください';
  }

  if (!values.category_id) {
    errors.category_id = 'カテゴリを選択してください';
  }

  if (values.location.length > 50) {
    errors.location = '保管場所は50文字以内で入力してください';
  }

  if (values.note.length > 200) {
    errors.note = '備考は200文字以内で入力してください';
  }

  return errors;
}

/**
 * 備品登録・編集の共通フォーム
 *
 * @param {{
 *   mode: 'create' | 'edit',
 *   initialValues?: { code?: string, name?: string, category_id?: number | string, note?: string },
 *   onSubmit: (payload: { code?: string, name: string, category_id: number, note: string | null }) => Promise<void>,
 *   cancelTo: string,
 *   onUnauthorized: () => void,
 * }} props
 */
export default function ItemForm({
  mode,
  initialValues,
  onSubmit,
  cancelTo,
  onUnauthorized,
}) {
  const isCreate = mode === 'create';

  const [values, setValues] = useState({
    code: initialValues?.code ?? '',
    name: initialValues?.name ?? '',
    category_id: initialValues?.category_id ? String(initialValues.category_id) : '',
    location: initialValues?.location ?? '',
    note: initialValues?.note ?? '',
  });
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMessage, setErrorMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    async function fetchCategories() {
      setCategoriesLoading(true);
      try {
        const data = await api.get('/api/categories');
        if (!active) return;
        setCategories(Array.isArray(data?.categories) ? data.categories : []);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setErrorMessage('エラーが発生しました。時間をおいて再度お試しください');
      } finally {
        if (active) {
          setCategoriesLoading(false);
        }
      }
    }

    fetchCategories();
    return () => {
      active = false;
    };
  }, [onUnauthorized]);

  function handleChange(field) {
    return (e) => {
      const nextValue = e.target.value;
      setValues((prev) => ({ ...prev, [field]: nextValue }));
      if (fieldErrors[field]) {
        setFieldErrors((prev) => {
          const next = { ...prev };
          delete next[field];
          return next;
        });
      }
    };
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMessage('');

    const clientErrors = validateForm(values, isCreate);
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const payload = {
        name: values.name.trim(),
        category_id: Number(values.category_id),
        location: values.location === '' ? null : values.location,
        note: values.note === '' ? null : values.note,
      };
      if (isCreate) {
        payload.code = values.code;
      }

      await onSubmit(payload);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          onUnauthorized();
          return;
        }
        if (err.status === 400 && Array.isArray(err.details)) {
          const serverErrors = {};
          for (const detail of err.details) {
            if (detail?.field && detail?.message && !serverErrors[detail.field]) {
              serverErrors[detail.field] = detail.message;
            }
          }
          setFieldErrors(serverErrors);
          return;
        }
        if (err.status === 403 || err.status === 409) {
          setErrorMessage(err.message);
          return;
        }
      }
      setErrorMessage('エラーが発生しました。時間をおいて再度お試しください');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="item-form" onSubmit={handleSubmit} noValidate>
      {errorMessage && (
        <div className="alert alert-error" role="alert">
          {errorMessage}
        </div>
      )}

      <div className="form-group">
        <label htmlFor="item-code" className="form-label">
          備品コード {isCreate && <span className="required-mark">*</span>}
        </label>
        {isCreate ? (
          <>
            <input
              id="item-code"
              type="text"
              className={`form-control${fieldErrors.code ? ' is-invalid' : ''}`}
              value={values.code}
              onChange={handleChange('code')}
              placeholder="例: PC-0001"
              disabled={submitting}
            />
            {fieldErrors.code && <p className="field-error">{fieldErrors.code}</p>}
          </>
        ) : (
          <p className="form-static">{values.code}</p>
        )}
      </div>

      <div className="form-group">
        <label htmlFor="item-name" className="form-label">
          備品名 <span className="required-mark">*</span>
        </label>
        <input
          id="item-name"
          type="text"
          className={`form-control${fieldErrors.name ? ' is-invalid' : ''}`}
          value={values.name}
          onChange={handleChange('name')}
          placeholder="例: ノートPC (ThinkPad)"
          disabled={submitting}
        />
        {fieldErrors.name && <p className="field-error">{fieldErrors.name}</p>}
      </div>

      <div className="form-group">
        <label htmlFor="item-category" className="form-label">
          カテゴリ <span className="required-mark">*</span>
        </label>
        <select
          id="item-category"
          className={`form-control${fieldErrors.category_id ? ' is-invalid' : ''}`}
          value={values.category_id}
          onChange={handleChange('category_id')}
          disabled={submitting || categoriesLoading}
        >
          <option value="">選択してください</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>
        {fieldErrors.category_id && <p className="field-error">{fieldErrors.category_id}</p>}
      </div>

      <div className="form-group">
        <label htmlFor="item-location" className="form-label">
          保管場所
        </label>
        <input
          id="item-location"
          type="text"
          className={`form-control${fieldErrors.location ? ' is-invalid' : ''}`}
          value={values.location}
          onChange={handleChange('location')}
          placeholder="例: 本社3F キャビネットA（50文字以内）"
          disabled={submitting}
        />
        {fieldErrors.location && <p className="field-error">{fieldErrors.location}</p>}
      </div>

      <div className="form-group">
        <label htmlFor="item-note" className="form-label">
          備考
        </label>
        <textarea
          id="item-note"
          rows={3}
          className={`form-control${fieldErrors.note ? ' is-invalid' : ''}`}
          value={values.note}
          onChange={handleChange('note')}
          placeholder="200文字以内で入力してください"
          disabled={submitting}
        />
        {fieldErrors.note && <p className="field-error">{fieldErrors.note}</p>}
      </div>

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? '送信中...' : isCreate ? '登録する' : '更新する'}
        </button>
        <Link to={cancelTo} className="btn btn-secondary">
          キャンセル
        </Link>
      </div>
    </form>
  );
}
