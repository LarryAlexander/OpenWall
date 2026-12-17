interface PersistenceErrorMessageProps {
  message: string | null;
  onDismiss: () => void;
}

export function PersistenceErrorMessage({ message, onDismiss }: PersistenceErrorMessageProps) {
  if (!message) return null;

  return (
    <div className="notice error persistence-error" role="alert">
      <span>{message}</span>
      <button className="text-button" type="button" onClick={onDismiss}>
        Dismiss
      </button>
    </div>
  );
}
