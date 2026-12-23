"use client";
import { useEffect, useRef, useState } from "react";
import {
  listenForSilence,
  silenceOtherPlayers,
} from "@/lib/client/focus-sound";
import type { StudioViewProps } from "@/features/studio/useStudioController";
import type { StudyOptions } from "@/lib/domain/study-options";

// Original sounds generated on-device. Keep playback out of account state.
export function FocusAudio({
  data,
  changeData,
}: Pick<StudioViewProps, "data" | "changeData">) {
  const output = useRef<GainNode | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const [sound, setSound] = useState("rain");
  const { volume = 25, muted = false } = data.studyOptions ?? {};
  const update = (patch: StudyOptions) =>
    changeData((d) => ({
      ...d,
      studyOptions: { ...d.studyOptions, ...patch },
    }));
  const stop = () => {
    const node = output.current;
    output.current = null;
    if (node) {
      node.disconnect();
      void (node.context as AudioContext).close().catch(() => {});
    }
  };
  useEffect(() => {
    const unsubscribe = listenForSilence(() => {
      stop();
      setPlaying(false);
    });
    return () => {
      unsubscribe();
      stop();
    };
  }, []);
  useEffect(() => {
    const node = output.current;
    if (node)
      node.gain.setTargetAtTime(
        muted ? 0 : volume / 500,
        node.context.currentTime,
        0.02,
      );
  }, [volume, muted]);
  async function play() {
    if (output.current) return;
    silenceOtherPlayers();
    setError("");
    let current: AudioContext | undefined;
    try {
      const context = new AudioContext();
      current = context;
      const gain = context.createGain();
      output.current = gain;
      gain.gain.value = muted ? 0 : volume / 500;
      gain.connect(context.destination);
      if (sound === "rain") {
        const buffer = context.createBuffer(
          1,
          context.sampleRate * 4,
          context.sampleRate,
        );
        const samples = buffer.getChannelData(0);
        let last = 0;
        for (let i = 0; i < samples.length; i++) {
          last = 0.83 * last + 0.17 * (2 * Math.random() - 1);
          samples[i] = last;
        }
        const rain = context.createBufferSource();
        rain.buffer = buffer;
        rain.loop = true;
        rain.connect(gain);
        rain.start();
      } else {
        for (const frequency of [196, 246.94, 293.66]) {
          const tone = context.createOscillator();
          tone.frequency.value = frequency;
          const level = context.createGain();
          level.gain.value = 0.08;
          tone.connect(level).connect(gain);
          tone.start();
        }
      }
      setPlaying(true);
      await context.resume();
    } catch {
      if (current && output.current?.context !== current) return;
      stop();
      setPlaying(false);
      setError(
        "Audio could not start. Check your browser’s sound settings and try again.",
      );
    }
  }
  return (
    <details className="card focus-audio" style={{ marginBlock: "1rem" }}>
      <summary style={{ cursor: "pointer" }}>
        Focus audio ·{" "}
        {playing ? (muted || !volume ? "Muted" : "Playing") : "Off"}
      </summary>
      <p className="muted">
        Generated on this device. Playback stops when you leave study tools or
        open an exam.
      </p>
      <div className="academy-actions" style={{ flexWrap: "wrap" }}>
        <select
          aria-label="Focus sound"
          disabled={playing}
          value={sound}
          onChange={(e) => setSound(e.target.value)}
        >
          <option value="rain">Soft rain</option>
          <option value="tones">Quiet chord</option>
        </select>
        <button
          type="button"
          className="btn ghost small"
          onClick={() => {
            if (playing) {
              stop();
              setPlaying(false);
            } else void play();
          }}
        >
          {playing ? "Stop audio" : "Play audio"}
        </button>
        <label>
          Volume {volume}%{" "}
          <input
            aria-label="Focus volume"
            type="range"
            min="0"
            max="100"
            value={volume}
            onChange={(e) => update({ volume: e.currentTarget.valueAsNumber })}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={muted}
            onChange={(e) => update({ muted: e.target.checked })}
          />{" "}
          Mute
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
