"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

const AmbientSculpture = dynamic(() => import("@/components/ambient-sculpture"), {
  ssr: false,
  loading: () => null,
});

export default function AmbientSculptureLoader() {
  const host = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const compactScreen = window.matchMedia("(max-width: 800px)").matches;
    const deviceMemory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    const lowMemory = typeof deviceMemory === "number" && deviceMemory <= 4;
    const lowCpu = typeof navigator.hardwareConcurrency === "number" && navigator.hardwareConcurrency <= 4;

    // The 3D decoration is intentionally omitted on phones and low-resource devices.
    if (reducedMotion || compactScreen || lowMemory || lowCpu) return;

    const element = host.current;
    if (!element) return;

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setEnabled(true);
        observer.disconnect();
      }
    }, { rootMargin: "180px" });

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={host} className="ambient-sculpture-loader" aria-hidden="true">
      {enabled ? <AmbientSculpture /> : <div className="ambient-sculpture-placeholder" />}
    </div>
  );
}
