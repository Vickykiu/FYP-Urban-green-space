import { useEffect, useRef } from 'react';

export default function ConfirmDialog({ open, title, message, stayLabel = 'Cancel', confirmLabel = 'Continue', onStay, onConfirm, danger = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);
  if (!open) return null;
  return <dialog ref={ref} className="notice-dialog confirm-dialog" aria-labelledby="confirm-dialog-title" aria-describedby="confirm-dialog-message"
    onCancel={event => { event.preventDefault(); onStay(); }}>
    <h2 id="confirm-dialog-title">{title}</h2>
    <p id="confirm-dialog-message">{message}</p>
    <div className="dialog-actions"><button className="secondary-button" onClick={onStay} autoFocus>{stayLabel}</button>
      <button className={danger ? 'admin-delete-button' : 'primary-button'} onClick={onConfirm}>{confirmLabel}</button></div>
  </dialog>;
}
