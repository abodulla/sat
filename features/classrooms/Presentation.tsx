"use client";
import { useState } from "react";
import { GeometryLab } from "@/features/study/GeometryLab";
import type { GeometryState } from "@/lib/domain/geometry";
export default function Presentation() {
  const [shape, save] = useState<GeometryState>();
  const [prompt, show] = useState("");
  return (
    <div className="lesson-stage">
      <h3>Class presentation</h3>
      <button
        className="btn secondary"
        type="button"
        onClick={(e) =>
          document.fullscreenElement
            ? document.exitFullscreen()
            : e.currentTarget.parentElement?.requestFullscreen?.()
        }
      >
        Toggle full screen
      </button>
      <GeometryLab
        value={shape}
        save={save}
        practice={(skill) => show("Discussion · " + skill)}
        tutor={show}
      />
      {prompt && <p role="status">{prompt}</p>}
    </div>
  );
}
