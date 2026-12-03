import { useUi } from '../store/ui';

/** Notiser nere till vänster på ritytan. */
export function Toasts() {
  const toasts = useUi((s) => s.toasts);
  const dismiss = useUi((s) => s.dismissToast);
  if (!toasts.length) return null;
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast" onClick={() => dismiss(t.id)}>
          <span className="ok">✓</span>
          <div>
            <b>{t.title}</b>
            {t.detail && <small>{t.detail}</small>}
          </div>
        </div>
      ))}
    </div>
  );
}
