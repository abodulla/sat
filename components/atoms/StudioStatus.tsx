import { CircleAlert, RotateCw } from "lucide-react";

export function StudioLoading({ children }: { children: string }) {
  return (
    <p className="studio-status studio-status--loading" role="status">
      <span className="studio-status__spinner" aria-hidden="true" />
      {children}
    </p>
  );
}

export function StudioError({
  title,
  message,
  onRetry,
  retryLabel = "Retry",
  busy = false,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  busy?: boolean;
}) {
  return (
    <div className="studio-status studio-status--error">
      <CircleAlert size={21} aria-hidden="true" />
      <div role="alert">
        <strong>{title}</strong>
        <p>{message}</p>
      </div>
      {onRetry && (
        <button type="button" className="studio-status__retry" disabled={busy} onClick={onRetry}>
          <RotateCw size={16} aria-hidden="true" />
          {retryLabel}
        </button>
      )}
    </div>
  );
}
