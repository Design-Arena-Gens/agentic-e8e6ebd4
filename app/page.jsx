"use client";

import { useEffect, useMemo, useRef, useState } from "react";

function formatDateTitle(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `Tacksamhetsstund ? ${y}-${m}-${day}`;
}

const MANUS_BANK = [
  "Ett djupt andetag. Allt ?r tillr?ckligt just nu.",
  "Tacksam f?r ljuset som hittar in.",
  "Varje liten stillhet ?r en g?va.",
  "Jag vilar i det som ?r.",
  "Hj?rtat mjuknar. Dagen blir l?ttare.",
  "Tacksam f?r v?rmen i ett leende.",
  "Andas ut. Plats f?r lugn och klarhet."
];

function pickManus() {
  return MANUS_BANK[Math.floor(Math.random() * MANUS_BANK.length)];
}

function useDailyManus() {
  // New manus each day, stable during the day
  return useMemo(() => pickManus(), []);
}

export default function Home() {
  const canvasRef = useRef(null);
  const [isRecording, setIsRecording] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [blobUrl, setBlobUrl] = useState("");
  const [manus, setManus] = useState("");
  const [title, setTitle] = useState(formatDateTitle());
  const [description, setDescription] = useState("");

  useEffect(() => {
    setManus(pickManus());
    setDescription("En kort stund av stillhet och tacksamhet. #tacksamhet #lugn");
  }, []);

  async function generateVideo({ aspect = "16:9", durationMs = 6000 } = {}) {
    if (isRecording) return;
    setIsRecording(true);
    setProgressPct(0);
    setBlobUrl("");

    const canvas = canvasRef.current;
    const width = aspect === "9:16" ? 1080 : 1920;
    const height = aspect === "9:16" ? 1920 : 1080;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");

    // Colors: golden, blue, green tones
    const palettes = [
      { skyTop: "#0b2236", skyBottom: "#0a1a29", sun: "#f6c453", haze: "rgba(246,196,83,0.18)", leaf: "#87d6a6" },
      { skyTop: "#0c2438", skyBottom: "#0b1f31", sun: "#ffd27a", haze: "rgba(255,210,122,0.16)", leaf: "#9ecae1" },
      { skyTop: "#0a2134", skyBottom: "#092030", sun: "#f2b56b", haze: "rgba(242,181,107,0.16)", leaf: "#8fdaa0" }
    ];
    const palette = palettes[Math.floor(Math.random() * palettes.length)];

    // Particles (floating dust/leaves)
    const particles = new Array(60).fill(0).map(() => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1 + Math.random() * 2,
      vx: -0.15 + Math.random() * 0.3,
      vy: -0.05 + Math.random() * 0.1,
      a: 0.4 + Math.random() * 0.4
    }));

    // Audio: soft pad + gentle waves
    const audioContext = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000 });
    const dest = audioContext.createMediaStreamDestination();

    // Gentle stereo pads (sine + triangle, slow LFO, lowpass)
    function createPad(freq, pan = -0.2, gain = 0.08) {
      const osc = audioContext.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      const tri = audioContext.createOscillator();
      tri.type = "triangle";
      tri.frequency.value = freq / 2;
      const lfo = audioContext.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.08 + Math.random() * 0.05; // slow movement
      const lfoGain = audioContext.createGain();
      lfoGain.gain.value = 12; // vibrato depth (cents-ish)
      const gainNode = audioContext.createGain();
      gainNode.gain.value = gain;
      const lp = audioContext.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 1200;
      const panner = new (audioContext.createStereoPanner || audioContext.createPanner).bind(audioContext)();
      if (panner.pan) panner.pan.value = pan; // StereoPanner

      // Subtle reverb-ish tail via feedback delay
      const delay = audioContext.createDelay(1.0);
      delay.delayTime.value = 0.22;
      const fb = audioContext.createGain();
      fb.gain.value = 0.2;

      // Wiring
      lfo.connect(lfoGain);
      lfoGain.connect(osc.detune);
      osc.connect(lp);
      tri.connect(lp);
      lp.connect(gainNode);
      gainNode.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(panner);
      panner.connect(dest);

      osc.start();
      tri.start();
      lfo.start();

      return { stop: () => { osc.stop(); tri.stop(); lfo.stop(); } };
    }

    // Soft shoreline noise (brown-ish)
    function createShoreNoise(gain = 0.05) {
      const bufferSize = 2 * audioContext.sampleRate;
      const noiseBuffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02; // brownish
        lastOut = data[i];
        data[i] *= 0.6;
      }
      const src = audioContext.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const lp = audioContext.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 1000;
      const g = audioContext.createGain();
      g.gain.value = gain;
      src.connect(lp);
      lp.connect(g);
      g.connect(dest);
      src.start();
      return { stop: () => src.stop() };
    }

    const padA = createPad(220, -0.2, 0.07);
    const padB = createPad(277.18, 0.2, 0.05); // A major color
    const shore = createShoreNoise(0.035);

    // Capture canvas + audio
    const fps = 30;
    const canvasStream = canvas.captureStream(fps);
    const stream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...dest.stream.getAudioTracks()
    ]);

    const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
      ? "video/webm;codecs=vp9,opus"
      : "video/webm";
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000, audioBitsPerSecond: 128_000 });
    const chunks = [];
    recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

    // Animation state
    const start = performance.now();

    function draw(t) {
      const elapsed = t - start;
      const p = Math.min(1, elapsed / durationMs);
      setProgressPct(p * 100);

      // Sky gradient
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, palette.skyTop);
      grad.addColorStop(1, palette.skyBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Sun
      const sunY = height * (0.8 - 0.3 * p); // rising
      const sunX = width * 0.5;
      const sunR = Math.max(width, height) * 0.12;
      const radial = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 1.4);
      radial.addColorStop(0, palette.sun);
      radial.addColorStop(1, "rgba(246,196,83,0)");
      ctx.fillStyle = radial;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();

      // Haze near horizon
      ctx.fillStyle = palette.haze;
      ctx.fillRect(0, height * 0.62, width, height * 0.4);

      // Gentle water line
      const horizonY = height * 0.66;
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const y = horizonY + i * 12 + Math.sin((elapsed / 1800 + i) * 2) * 2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= width; x += 12) {
          const dy = Math.sin((x / 140 + elapsed / 1600 + i) * 2) * 2;
          ctx.lineTo(x, y + dy);
        }
        ctx.stroke();
      }

      // Floating particles/leaves
      ctx.fillStyle = palette.leaf;
      particles.forEach(pt => {
        pt.x += pt.vx;
        pt.y += pt.vy + Math.sin((t / 700) + pt.x * 0.01) * 0.05;
        if (pt.x < -10) pt.x = width + 10;
        if (pt.x > width + 10) pt.x = -10;
        if (pt.y < -10) pt.y = height + 10;
        if (pt.y > height + 10) pt.y = -10;
        ctx.globalAlpha = pt.a;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      });

      // Center text: "TACKSAMHET"
      const fontSize = Math.min(width, height) * 0.08;
      ctx.font = `700 ${fontSize}px Inter, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      // Subtle glow
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.fillText("TACKSAMHET", width / 2 + 2, height / 2 + 2);
      ctx.fillStyle = "#fff7e6";
      ctx.fillText("TACKSAMHET", width / 2, height / 2);

      // Manus (one short line), fade in/out
      const manusAlpha = p < 0.15 ? p / 0.15 : (p > 0.85 ? (1 - p) / 0.15 : 1);
      ctx.globalAlpha = Math.max(0, Math.min(1, manusAlpha)) * 0.9;
      const manusFont = Math.min(width, height) * 0.03;
      ctx.font = `500 ${manusFont}px Inter, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif`;
      ctx.fillStyle = "#e9f3ff";
      wrapText(ctx, manus, width / 2, height * 0.78, width * 0.8, manusFont * 1.35);
      ctx.globalAlpha = 1;

      if (elapsed < durationMs) {
        requestAnimationFrame(draw);
      }
    }

    function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
      const words = text.split(" ");
      let line = "";
      const lines = [];
      for (let n = 0; n < words.length; n++) {
        const testLine = line + words[n] + " ";
        const metrics = ctx.measureText(testLine);
        if (metrics.width > maxWidth && n > 0) {
          lines.push(line.trim());
          line = words[n] + " ";
        } else {
          line = testLine;
        }
      }
      lines.push(line.trim());
      const startY = y - ((lines.length - 1) * lineHeight) / 2;
      lines.forEach((ln, i) => ctx.fillText(ln, x, startY + i * lineHeight));
    }

    // Start recording and animation
    await audioContext.resume();
    recorder.start();
    requestAnimationFrame(draw);

    await new Promise((r) => setTimeout(r, durationMs + 80));
    recorder.stop();

    const blob = await new Promise((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
    });

    // Cleanup audio
    padA.stop();
    padB.stop();
    shore.stop();
    dest.disconnect();
    audioContext.close();

    const url = URL.createObjectURL(blob);
    setBlobUrl(url);
    setIsRecording(false);
  }

  function download() {
    if (!blobUrl) return;
    const a = document.createElement("a");
    const d = new Date();
    a.href = blobUrl;
    a.download = `${formatDateTitle(d)}.webm`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  return (
    <div className="container">
      <div className="header">
        <div className="brand">Tacksamhetsstund</div>
        <span className="badge">Automatiserad 6s video ? 16:9/9:16</span>
      </div>

      <div className="row" style={{ marginTop: 16 }}>
        <div className="left card">
          <canvas ref={canvasRef} />
          <div className="progress" style={{ marginTop: 12 }}>
            <span style={{ width: `${progressPct}%` }} />
          </div>
          <div className="controls" style={{ marginTop: 12 }}>
            <button onClick={() => generateVideo({ aspect: "16:9" })} disabled={isRecording}>
              Skapa 6s (16:9)
            </button>
            <button className="secondary" onClick={() => generateVideo({ aspect: "9:16" })} disabled={isRecording}>
              Skapa 6s (9:16)
            </button>
            <button className="secondary" onClick={download} disabled={!blobUrl}>
              Ladda ner
            </button>
          </div>
        </div>
        <div className="right card">
          <div className="meta">
            <div style={{ marginBottom: 8 }}>Stil: positiv, stillsam, naturliga f?rger, ingen r?st, inga varum?rken.</div>
            <label className="small">Titel</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              style={{ width: "100%", margin: "6px 0 12px", padding: 10, borderRadius: 10, border: "1px solid rgba(255,255,255,.15)", background: "rgba(255,255,255,.06)", color: "#e6f2ff" }}
            />
            <label className="small">Beskrivning</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              style={{ width: "100%", margin: "6px 0 12px", padding: 10, borderRadius: 10, border: "1px solid rgba(255,255,255,.15)", background: "rgba(255,255,255,.06)", color: "#e6f2ff", resize: "vertical" }}
            />
            <label className="small">Manus/id? (1 mening)</label>
            <textarea
              value={manus}
              onChange={(e) => setManus(e.target.value)}
              rows={2}
              style={{ width: "100%", margin: "6px 0 12px", padding: 10, borderRadius: 10, border: "1px solid rgba(255,255,255,.15)", background: "rgba(255,255,255,.06)", color: "#e6f2ff", resize: "vertical" }}
            />
            <div className="small">Tips: Publicera p? YouTube som <span className="badge">Kort (Short)</span>. Titeln:
              <span style={{ display: "block", marginTop: 6, color: "#fff" }}>{title}</span>
            </div>
            {blobUrl && (
              <div style={{ marginTop: 12 }}>
                <video src={blobUrl} controls style={{ width: "100%", borderRadius: 12 }} />
              </div>
            )}
            <div className="footer">Varje video ska k?nnas som ett djupt andetag.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
