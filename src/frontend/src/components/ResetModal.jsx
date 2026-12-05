import ModalSheet from "./ModalSheet.jsx";

export default function ResetModal({ isOpen, onConfirm, onCancel }) {
  if (!isOpen) return null;
  return (
    <ModalSheet onDismiss={onCancel} dismissOutside aria-labelledby="reset-modal-title"
      className="w-[calc(100%_-_2rem)] max-w-sm rounded-2xl p-6">
      <h2 id="reset-modal-title" className="font-display text-xl font-bold">Start over?</h2>
      <p className="mt-2 mb-6 text-sm text-ink-secondary">
        This will clear your current trip plan, packing list, and all saved data. This can&rsquo;t be undone.
      </p>
      <div className="flex gap-3">
        <button type="button" onClick={onConfirm} className="flex-1 rounded-xl bg-conflict px-3 py-2 text-sm font-semibold text-white">Start Fresh</button>
        <button type="button" autoFocus onClick={onCancel} className="flex-1 rounded-xl border border-line-strong px-3 py-2 text-sm font-semibold">Keep My Trip</button>
      </div>
    </ModalSheet>
  );
}
