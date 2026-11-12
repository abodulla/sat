import { Sparkles } from "lucide-react";

export function Empty({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="empty-state">
      <Sparkles
        size={27}
        style={{ margin: "0 auto 10px", color: "var(--lime)" }}
      />
      <strong>{title}</strong>
      <p>{detail}</p>
    </div>
  );
}
