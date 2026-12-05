import { useEffect, useRef, useState } from "react";
import SproutLogo from "./SproutLogo.jsx";

const SPLASH_KEY = "sr:splashSeen";

export function shouldShowSplash() {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get("splash") === "1") return true;
  if (params.get("noSplash") === "1") return false;
  // Don't block automated E2E tests unless explicitly requested with ?splash=1
  if (navigator.webdriver) return false;
  try {
    return sessionStorage.getItem(SPLASH_KEY) !== "1";
  } catch {
    return true;
  }
}

export default function SplashScreen({ onFinish }) {
  const [fading, setFading] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const doneRef = useRef(false);
  const reduceMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    try {
      sessionStorage.setItem(SPLASH_KEY, "1");
    } catch {
      /* ignore storage errors */
    }
    setFading(true);
    window.setTimeout(() => onFinish?.(), 320);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") finish();
    };
    window.addEventListener("keydown", onKey);
    const timeoutMs = reduceMotion || videoFailed ? 1200 : 4200;
    const timer = window.setTimeout(finish, timeoutMs);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [reduceMotion, videoFailed]);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="SproutRoute intro — click to skip"
      onClick={finish}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#F8F6F0] cursor-pointer select-none transition-opacity duration-300 ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      {!reduceMotion && !videoFailed ? (
        <video
          src="/SproutRouteLaunch.mp4"
          autoPlay
          muted
          playsInline
          onEnded={finish}
          onError={() => setVideoFailed(true)}
          className="max-h-[78vh] max-w-[90vw] object-contain"
        />
      ) : (
        <div className="flex flex-col items-center gap-3">
          <SproutLogo size={112} />
          <p className="font-display font-extrabold text-2xl tracking-tight text-[#102018]">
            Sprout<span className="text-[#0F6B40]">Route</span>
          </p>
        </div>
      )}

      <span className="mt-4 text-[11px] font-mono uppercase tracking-[0.18em] text-[#5C6E63]">
        Tap anywhere to skip
      </span>
    </div>
  );
}
