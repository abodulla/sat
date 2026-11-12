export function Toast({ message, error }: { message: string; error: boolean }) {
  return (
    <div role="status" className={`toast-react ${error ? "error" : ""}`}>
      {message}
    </div>
  );
}
