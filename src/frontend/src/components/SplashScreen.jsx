import { useEffect, useState } from "react";
import ModalSheet from "./ModalSheet.jsx";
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
  const [reduceMotion, setReduceMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduceMotion(preference.matches);
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (fading) return;
    const timer = window.setTimeout(() => setFading(true), reduceMotion || videoFailed ? 1200 : 4200);
    return () => window.clearTimeout(timer);
  }, [fading, reduceMotion, videoFailed]);

  useEffect(() => {
    if (!fading) return;
    try { sessionStorage.setItem(SPLASH_KEY, "1"); } catch { /* Storage is optional. */ }
    const timer = window.setTimeout(onFinish, reduceMotion ? 80 : 300);
    return () => window.clearTimeout(timer);
  }, [fading, reduceMotion, onFinish]);

  const finish = () => setFading(true);
  return (
    <ModalSheet aria-label="SproutRoute intro" onDismiss={finish} className="sr-launch-intro">
      <button type="button" aria-label="Skip intro" onClick={finish}
        className={`flex h-full w-full flex-col items-center justify-center text-center transition-opacity duration-300 motion-reduce:duration-[80ms] ${fading ? "opacity-0" : "opacity-100"}`}>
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
      </button>
    </ModalSheet>
  );
}
