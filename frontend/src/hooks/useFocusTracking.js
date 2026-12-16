import { useState, useRef, useEffect } from "react";

// Maximum interval between valid detections.
// Longer gaps are counted as unknown time.

const MAX_SAMPLE_GAP = 2000;

const emptyStats = {
  monitoringMs: 0,
  phoneVisibleMs: 0,
  noPhoneMs: 0,
  unknownMs: 0,
};

export default function useFocusTracking() {
  const activeRef = useRef(false);

  const startedAtRef = useRef(0);

  const lastSampleRef = useRef(null);

  const totalsRef = useRef({
    ...emptyStats,
  });

  const [stats, setStats] = useState({
    ...emptyStats,
  });

  // ========================================
  // START NEW TRACKING SESSION
  // ========================================

  function startTracking() {
    activeRef.current = true;

    startedAtRef.current = performance.now();

    lastSampleRef.current = null;

    totalsRef.current = {
      ...emptyStats,
    };

    setStats({
      ...emptyStats,
    });
  }

  // ========================================
  // CALCULATE CURRENT STATISTICS
  // ========================================

  function getSnapshot() {
    const totals = {
      ...totalsRef.current,
    };

    if (activeRef.current) {
      totals.monitoringMs = performance.now() - startedAtRef.current;
    }

    totals.unknownMs = Math.max(
      0,
      totals.monitoringMs - totals.phoneVisibleMs - totals.noPhoneMs,
    );

    return totals;
  }

  // ========================================
  // PROCESS YOLO DETECTION SAMPLE
  // ========================================

  function recordDetection(detected) {
    if (!activeRef.current) {
      return;
    }

    const now = performance.now();

    const previous = lastSampleRef.current;

    if (previous) {
      const elapsed = now - previous.time;

      // Do not count long gaps as confirmed
      // phone visibility or no-phone time.

      if (elapsed <= MAX_SAMPLE_GAP && previous.detected === detected) {
        if (detected) {
          totalsRef.current.phoneVisibleMs += elapsed;
        } else {
          totalsRef.current.noPhoneMs += elapsed;
        }
      }
    }

    lastSampleRef.current = {
      detected,
      time: now,
    };
  }

  // ========================================
  // STOP TRACKING
  // ========================================

  function stopTracking() {
    if (!activeRef.current) {
      return getSnapshot();
    }

    const finalStats = getSnapshot();

    activeRef.current = false;

    lastSampleRef.current = null;

    totalsRef.current = finalStats;

    setStats(finalStats);

    return finalStats;
  }

  // ========================================
  // UPDATE DISPLAY EVERY SECOND
  // ========================================

  useEffect(() => {
    const interval = setInterval(() => {
      if (activeRef.current) {
        setStats(getSnapshot());
      }
    }, 1000);

    return () => {
      clearInterval(interval);
    };
  }, []);

  // ========================================
  // RETURN TRACKING CONTROLS
  // ========================================

  return {
    stats,
    startTracking,
    recordDetection,
    stopTracking,
    getSnapshot,
  };
}
