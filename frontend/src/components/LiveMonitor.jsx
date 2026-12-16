
import { useState, useRef, useEffect } from "react";

import SaveFocusSession from "./SaveFocusSession.jsx";
import useFocusTracking from "../hooks/useFocusTracking";
import FocusInsights from "./FocusInsights";

import {
  Camera,
  VideoOff,
  Smartphone,
  ShieldCheck,
  Play,
  Square,
  Volume2,
  Cpu,
  Activity,
  Gauge,
  Maximize2
} from "lucide-react";

import {
  initializePhoneAudio,
  playWarning,
  stopWarning
} from "../services/phoneAudio";

import "./LiveMonitor.css";


// ==========================================
// OPTIMIZED CONFIGURATION
// ==========================================

const API_URL = "http://localhost:8000";

const PHONE_COOLDOWN = 15000;

const MIN_FRAME_INTERVAL = 60;

const REQUEST_TIMEOUT = 15000;

const MAX_CAPTURE_WIDTH = 1280;

const MAX_CAPTURE_HEIGHT = 720;

const JPEG_QUALITY = 0.85;

const DUPLICATE_FRAME_DELAY = 20;


// ==========================================
// LIVE MONITOR
// ==========================================

export default function LiveMonitor({
  token,
  visible = true,
  onOpen
}) {

  // ========================================
  // REFERENCES
  // ========================================

  const focusTracking = useFocusTracking();

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const activeRef = useRef(false);
  const startingRef = useRef(false);

  const requestRef = useRef(null);
  const generationRef = useRef(0);

  const lastAlertRef = useRef(0);

  const soundRef = useRef(true);
  const audioReadyRef = useRef(false);

  const warningCountRef = useRef(0);


  // ========================================
  // COMPONENT STATE
  // ========================================

  const [running, setRunning] = useState(false);

  const [starting, setStarting] = useState(false);

  const [error, setError] = useState("");

  const [audioError, setAudioError] = useState("");

  const [audioStatus, setAudioStatus] = useState("");

  const [soundEnabled, setSoundEnabled] =
    useState(true);

  const [phoneDetected, setPhoneDetected] =
    useState(false);

  const [detections, setDetections] =
    useState([]);

  const [signals, setSignals] = useState(0);

  const [device, setDevice] = useState("—");

  const [precision, setPrecision] =
    useState("—");

  const [latency, setLatency] = useState(0);

  const [inferenceLatency, setInferenceLatency] =
    useState(0);

  const [decodeLatency, setDecodeLatency] =
    useState(0);

  const [queueLatency, setQueueLatency] =
    useState(0);

  const [fps, setFps] = useState(0);

  const [confidence, setConfidence] =
    useState(0);

  const [threshold, setThreshold] =
    useState(null);

  const [imageSize, setImageSize] =
    useState(null);

  const [resolution, setResolution] =
    useState("—");

  const [frameRatio, setFrameRatio] =
    useState("4 / 3");

  const [warningCount, setWarningCount] =
    useState(0);

  const [completedSession, setCompletedSession] =
    useState(null);


  // ========================================
  // PREPARE AUDIO
  // ========================================

  async function prepareAudio() {

    try {

      await initializePhoneAudio();

      audioReadyRef.current = true;

      setAudioError("");

      return true;

    } catch (err) {

      audioReadyRef.current = false;

      setAudioError(
        "Audio initialization failed: " +
        err.message
      );

      return false;

    }

  }


  // ========================================
  // AUTOMATIC PHONE WARNING
  // ========================================

  function playPhoneWarning() {

    if (
      !soundRef.current ||
      !audioReadyRef.current ||
      !activeRef.current
    ) {

      return false;

    }

    try {

      const played = playWarning();

      if (played) {

        warningCountRef.current += 1;

        setWarningCount(
          warningCountRef.current
        );

        setAudioError("");

        setAudioStatus(
          "Phone warning played"
        );

      }

      return played;

    } catch (err) {

      audioReadyRef.current = false;

      setAudioError(
        err.message +
        " Click Test audio to reactivate sound."
      );

      return false;

    }

  }


  // ========================================
  // ENABLE / DISABLE AUDIO
  // ========================================

  async function changeSound(enabled) {

    soundRef.current = enabled;

    setSoundEnabled(enabled);

    setAudioError("");
    setAudioStatus("");

    if (!enabled) {

      stopWarning();

      return;

    }

    const generation =
      generationRef.current;

    const ready = await prepareAudio();

    if (
      ready &&
      soundRef.current &&
      generation === generationRef.current
    ) {

      lastAlertRef.current = 0;

      setAudioStatus(
        "Automatic phone warnings enabled"
      );

    }

  }


  // ========================================
  // TEST AUDIO
  // ========================================

  async function testAudio() {

    const generation =
      generationRef.current;

    soundRef.current = true;

    setSoundEnabled(true);

    setAudioError("");
    setAudioStatus("");

    const ready = await prepareAudio();

    if (
      !ready ||
      !soundRef.current ||
      generation !== generationRef.current
    ) {

      return;

    }

    try {

      stopWarning();

      if (playWarning()) {

        setAudioStatus(
          "Audio test successful!"
        );

        lastAlertRef.current = 0;

      }

    } catch (err) {

      setAudioError(
        "Audio test failed: " +
        err.message
      );

    }

  }


  // ========================================
  // RELEASE CAMERA RESOURCES
  // ========================================

  function releaseResources() {

    activeRef.current = false;

    startingRef.current = false;

    generationRef.current += 1;

    requestRef.current?.abort();

    requestRef.current = null;

    if (streamRef.current) {

      streamRef.current
        .getTracks()
        .forEach(track => {

          track.onended = null;

          track.stop();

        });

      streamRef.current = null;

    }

    if (videoRef.current) {

      videoRef.current.pause();

      videoRef.current.srcObject = null;

    }

    if (canvasRef.current) {

      const canvas = canvasRef.current;

      const context =
        canvas.getContext("2d");

      context?.clearRect(
        0,
        0,
        canvas.width,
        canvas.height
      );

    }

    stopWarning();

    lastAlertRef.current = 0;

  }


  // ========================================
  // STOP CAMERA AND PRESERVE PRIVATE SESSION
  // ========================================

  function stopMonitor() {

    const wasRunning =
      activeRef.current;

    if (wasRunning) {

      const finalStats =
        focusTracking.stopTracking();

      if (
        finalStats &&
        finalStats.monitoringMs >= 1000
      ) {

        setCompletedSession({

          key: crypto.randomUUID(),

          stats: finalStats,

          warningCount:
            warningCountRef.current

        });

      }

    }

    releaseResources();

    setRunning(false);
    setStarting(false);

    setPhoneDetected(false);
    setDetections([]);

    setLatency(0);
    setInferenceLatency(0);
    setDecodeLatency(0);
    setQueueLatency(0);

    setFps(0);
    setConfidence(0);

    setDevice("—");
    setPrecision("—");

    setResolution("—");

    setAudioStatus("");

  }


  // ========================================
  // START CAMERA
  // ========================================

  async function startMonitor() {

    if (
      activeRef.current ||
      startingRef.current
    ) {

      return;

    }

    if (!token) {

      setError(
        "Please sign in before starting monitoring."
      );

      return;

    }

    startingRef.current = true;

    const generation =
      ++generationRef.current;

    setStarting(true);

    setError("");
    setAudioError("");
    setAudioStatus("");

    try {

      // Initialize optional audio from
      // the student's Start button action.

      if (soundRef.current) {

        const ready = await prepareAudio();

        if (
          generation !== generationRef.current
        ) {

          return;

        }

        if (ready) {

          setAudioStatus(
            "Automatic phone warnings enabled"
          );

        }

      }

      // Check camera support.

      if (!navigator.mediaDevices?.getUserMedia) {

        throw new Error(
          "Camera access is unavailable."
        );

      }

      // Optimized camera resolution.

      const stream =
        await navigator.mediaDevices.getUserMedia({

          video: {

            width: {
              ideal: 1280,
              max: 1280
            },

            height: {
              ideal: 720,
              max: 720
            },

            frameRate: {
              ideal: 30,
              max: 30
            }

          },

          audio: false

        });

      // Stop camera if Start was cancelled
      // while permission was pending.

      if (
        generation !== generationRef.current
      ) {

        stream.getTracks().forEach(
          track => track.stop()
        );

        return;

      }

      streamRef.current = stream;

      const video = videoRef.current;

      if (!video) {

        throw new Error(
          "Camera preview unavailable."
        );

      }

      video.srcObject = stream;

      await video.play();

      if (
        generation !== generationRef.current
      ) {

        return;

      }

      // Handle camera permission revocation.

      stream.getVideoTracks().forEach(track => {

        track.onended = () => {

          if (
            generation === generationRef.current
          ) {

            stopMonitor();

            setError(
              "Camera disconnected or permission revoked."
            );

          }

        };

      });

      // Reset metrics for the new session.

      activeRef.current = true;

      lastAlertRef.current = 0;

      warningCountRef.current = 0;

      setWarningCount(0);
      setSignals(0);

      setDetections([]);
      setPhoneDetected(false);

      setConfidence(0);
      setLatency(0);
      setInferenceLatency(0);
      setDecodeLatency(0);
      setQueueLatency(0);
      setFps(0);

      if (
        video.videoWidth &&
        video.videoHeight
      ) {

        setFrameRatio(
          `${video.videoWidth} / ${video.videoHeight}`
        );

        setResolution(
          `${video.videoWidth} × ${video.videoHeight}`
        );

      }

      setCompletedSession(null);

      focusTracking.startTracking();

      setRunning(true);

    } catch (err) {

      if (
        generation === generationRef.current
      ) {

        stopMonitor();

        setError(
          "Could not start camera: " +
          err.message
        );

      }

    } finally {

      if (
        generation === generationRef.current
      ) {

        startingRef.current = false;

        setStarting(false);

      }

    }

  }


  // ========================================
  // OPTIMIZED YOLO DETECTION LOOP
  // ========================================

  useEffect(() => {

    if (!running || !token) return;

    let cancelled = false;

    let timer;

    let previousPhone = false;

    let previousFrameTime = -1;

    let lastCompletedAt = 0;

    let smoothedFps = 0;

    const generation =
      generationRef.current;


    // Check whether the session is active.

    function isActive() {

      return (

        !cancelled &&

        activeRef.current &&

        generation === generationRef.current

      );

    }


    // Schedule the next frame.

    function scheduleNext(delay) {

      if (isActive()) {

        timer = setTimeout(

          detectFrame,

          delay

        );

      }

    }


    // ======================================
    // PROCESS ONE CAMERA FRAME
    // ======================================

    async function detectFrame() {

      if (!isActive()) return;

      const video = videoRef.current;

      const canvas = canvasRef.current;

      // Wait until the camera has a valid frame.

      if (

        !video ||

        !canvas ||

        video.readyState < 2 ||

        !video.videoWidth ||

        !video.videoHeight

      ) {

        scheduleNext(50);

        return;

      }


      // Avoid processing duplicate frames.

      if (
        video.currentTime === previousFrameTime
      ) {

        scheduleNext(
          DUPLICATE_FRAME_DELAY
        );

        return;

      }

      previousFrameTime =
        video.currentTime;

      const frameStart =
        performance.now();

      let controller;

      let requestTimer;


      try {

        // ==================================
        // OPTIMIZED FRAME RESOLUTION
        // ==================================

        const sourceWidth =
          video.videoWidth;

        const sourceHeight =
          video.videoHeight;

        const scale = Math.min(

          1,

          MAX_CAPTURE_WIDTH / sourceWidth,

          MAX_CAPTURE_HEIGHT / sourceHeight

        );

        const width = Math.max(

          1,

          Math.round(sourceWidth * scale)

        );

        const height = Math.max(

          1,

          Math.round(sourceHeight * scale)

        );


        if (

          canvas.width !== width ||

          canvas.height !== height

        ) {

          canvas.width = width;

          canvas.height = height;

          setFrameRatio(
            `${sourceWidth} / ${sourceHeight}`
          );

          setResolution(
            `${sourceWidth} × ${sourceHeight}`
          );

        }


        const context =
          canvas.getContext("2d", {
            alpha: false
          });

        if (!context) {

          throw new Error(
            "Canvas context unavailable."
          );

        }

        context.imageSmoothingEnabled = true;

        context.imageSmoothingQuality = "medium";

        context.drawImage(

          video,

          0,

          0,

          width,

          height

        );


        // ==================================
        // OPTIMIZED JPEG ENCODING
        // ==================================

        const blob =
          await new Promise(resolve => {

            canvas.toBlob(

              resolve,

              "image/jpeg",

              JPEG_QUALITY

            );

          });

        if (!isActive()) return;

        if (!blob) {

          throw new Error(
            "Could not capture camera frame."
          );

        }


        // ==================================
        // SEND FRAME TO LOCAL FASTAPI
        // ==================================

        const formData = new FormData();

        formData.append(

          "image",

          blob,

          "frame.jpg"

        );

        controller = new AbortController();

        requestRef.current = controller;

        requestTimer = setTimeout(() => {

          controller.abort();

        }, REQUEST_TIMEOUT);


        const response = await fetch(

          `${API_URL}/monitor/detect`,

          {

            method: "POST",

            headers: {

              Authorization: `Bearer ${token}`

            },

            body: formData,

            signal: controller.signal,

            cache: "no-store"

          }

        );


        const data = await response.json();

        if (!response.ok) {

          throw new Error(

            typeof data.detail === "string"

              ? data.detail

              : "Phone detection request failed."

          );

        }

        if (!isActive()) return;


        // ==================================
        // READ DETECTION RESULTS
        // ==================================

        const currentDetections =

          Array.isArray(data.detections)

            ? data.detections

            : [];


        const detected =

          data.phone_detected === true ||

          currentDetections.length > 0;


        const bestConfidence = Math.max(

          0,

          ...currentDetections.map(

            box => Number(box.confidence) || 0

          )

        );


        // ==================================
        // UPDATE PERSONAL LIVE INSIGHTS
        // ==================================

        setDetections(currentDetections);

        setPhoneDetected(detected);

        setConfidence(
          Math.round(bestConfidence * 100)
        );

        focusTracking.recordDetection(
          detected
        );

        setDevice(data.device || "—");

        setPrecision(data.precision || "—");


        // ==================================
        // PERFORMANCE MEASUREMENTS
        // ==================================

        const completedAt =
          performance.now();

        const endToEndLatency =
          completedAt - frameStart;

        setLatency(

          Number(endToEndLatency.toFixed(2))

        );

        setInferenceLatency(

          Number(data.inference_ms) || 0

        );

        setDecodeLatency(

          Number(data.decode_ms) || 0

        );

        setQueueLatency(

          Number(data.queue_ms) || 0

        );


        if (
          typeof data.confidence_threshold ===
          "number"
        ) {

          setThreshold(

            Math.round(
              data.confidence_threshold * 100
            )

          );

        }

        if (
          typeof data.image_size === "number"
        ) {

          setImageSize(data.image_size);

        }


        // ==================================
        // DETECTION FPS
        // ==================================

        if (lastCompletedAt > 0) {

          const elapsed =
            completedAt - lastCompletedAt;

          const measuredFps =

            1000 / Math.max(elapsed, 1);

          smoothedFps = smoothedFps

            ? smoothedFps * 0.7 +
              measuredFps * 0.3

            : measuredFps;

          setFps(

            Number(smoothedFps.toFixed(1))

          );

        }

        lastCompletedAt = completedAt;


        // ==================================
        // PRIVATE PHONE SIGNAL COUNTER
        // ==================================

        if (detected && !previousPhone) {

          setSignals(

            value => value + 1

          );

        }

        previousPhone = detected;


        // ==================================
        // OPTIONAL AUTOMATIC AUDIO WARNING
        // ==================================

        const now = Date.now();

        if (

          detected &&

          isActive() &&

          soundRef.current &&

          audioReadyRef.current &&

          now - lastAlertRef.current >=
            PHONE_COOLDOWN

        ) {

          const played =
            playPhoneWarning();

          if (played) {

            lastAlertRef.current = now;

          }

        }


      } catch (err) {

        if (isActive()) {

          const message =

            err.name === "AbortError"

              ? "Phone detection request timed out."

              : err.message;

          stopMonitor();

          setError(message);

        }

      } finally {

        clearTimeout(requestTimer);

        if (
          requestRef.current === controller
        ) {

          requestRef.current = null;

        }


        // Process only one request at a time.

        if (isActive()) {

          const elapsed =

            performance.now() - frameStart;

          const delay = Math.max(

            0,

            MIN_FRAME_INTERVAL - elapsed

          );

          scheduleNext(delay);

        }

      }

    }


    detectFrame();


    // Clean up pending requests.

    return () => {

      cancelled = true;

      clearTimeout(timer);

      requestRef.current?.abort();

    };

  }, [running, token]);


  // ========================================
  // CAMERA CLEANUP ON APPLICATION EXIT
  // ========================================

  useEffect(() => {

    function handlePageHide() {

      stopMonitor();

    }

    window.addEventListener(

      "pagehide",

      handlePageHide

    );

    return () => {

      window.removeEventListener(

        "pagehide",

        handlePageHide

      );

      releaseResources();

    };

  }, []);


  // ========================================
  // FLOATING CAMERA
  // ========================================

  const floating =

    !visible && (running || starting);


  // ========================================
  // USER INTERFACE
  // ========================================

  return (

    <section

      className={

        floating

          ? "optimized-monitor floating-monitor"

          : "student-card optimized-monitor"

      }

      style={{

        display:

          !visible && !running && !starting

            ? "none"

            : undefined

      }}

    >


      {/* HEADER */}

      <div className="optimized-monitor-heading">

        <div>

          <h2>

            {floating

              ? "Live Monitor"

              : "Live Study Monitor"}

          </h2>

          {!floating && (

            <p className="muted">

              Your personal focus companion.

            </p>

          )}

        </div>


        {running ? (

          <span className="monitor-active-label">

            <span className="monitor-active-dot" />

            Camera active

          </span>

        ) : (

          <Camera size={25} />

        )}

      </div>


      {/* CAMERA PREVIEW */}

      <div

        className="optimized-camera-preview"

        style={{

          aspectRatio: frameRatio

        }}

      >

        <video

          ref={videoRef}

          muted

          playsInline

          autoPlay

          style={{

            visibility:

              running ? "visible" : "hidden"

          }}

        />


        {!running && (

          <div className="optimized-camera-placeholder">

            <VideoOff size={45} />

            <h3>

              {starting

                ? "Starting camera..."

                : "Camera is turned off"}

            </h3>

          </div>

        )}


        {/* YOLO BOUNDING BOXES */}

        {running && detections.map((box, index) => (

          <div

            key={index}

            className="optimized-phone-box"

            style={{

              left: `${box.x1 * 100}%`,

              top: `${box.y1 * 100}%`,

              width: `${
                (box.x2 - box.x1) * 100
              }%`,

              height: `${
                (box.y2 - box.y1) * 100
              }%`

            }}

          >

            <span>

              Phone {
                Math.round(box.confidence * 100)
              }%

            </span>

          </div>

        ))}

      </div>


      {/* HIDDEN CAPTURE CANVAS */}

      <canvas

        ref={canvasRef}

        hidden

      />


      {/* PHONE DETECTION STATUS */}

      <div

        className={

          `optimized-monitor-status ${
            phoneDetected ? "phone-present" : ""
          }`

        }

      >

        <Smartphone size={18} />

        {!running

          ? "Monitoring inactive"

          : phoneDetected

            ? `Possible phone detected (${confidence}%)`

            : "No phone detected"}

      </div>


      {/* PERFORMANCE METRICS */}

      {!floating && (

        <div className="optimized-monitor-metrics">


          <div className="monitor-metric">

            <Smartphone size={24} />

            <span>Phone signals</span>

            <strong>{signals}</strong>

          </div>


          <div className="monitor-metric">

            <Cpu size={24} />

            <span>Processing device</span>

            <strong>{device}</strong>

          </div>


          <div className="monitor-metric">

            <Activity size={24} />

            <span>Detection latency</span>

            <strong>

              {running

                ? `${latency} ms`

                : "—"}

            </strong>

          </div>


          <div className="monitor-metric">

            <Activity size={24} />

            <span>YOLO inference</span>

            <strong>

              {running

                ? `${inferenceLatency} ms`

                : "—"}

            </strong>

          </div>


          <div className="monitor-metric">

            <Gauge size={24} />

            <span>Detection FPS</span>

            <strong>

              {running ? fps : "—"}

            </strong>

          </div>


          <div className="monitor-metric">

            <Volume2 size={24} />

            <span>Warnings triggered</span>

            <strong>{warningCount}</strong>

          </div>

        </div>

      )}


      {/* TECHNICAL INFORMATION */}

      {!floating && (

        <div className="monitor-technical-info">

          <span>Model: YOLO11s</span>

          <span>

            Precision: {precision}

          </span>

          <span>

            Camera: {resolution}

          </span>

          <span>

            Threshold: {

              threshold === null

                ? "—"

                : `${threshold}%`

            }

          </span>

          <span>

            Inference size: {imageSize || "—"}

          </span>

          <span>

            JPEG quality: 85%

          </span>

          <span>

            Decode: {decodeLatency} ms

          </span>

          <span>

            Queue: {queueLatency} ms

          </span>

          <span>

            Warning cooldown: 15 seconds

          </span>

        </div>

      )}


      {/* START / STOP CONTROLS */}

      <div className="optimized-monitor-controls">

        {!floating && (

          <button

            type="button"

            className="focus-primary"

            onClick={startMonitor}

            disabled={running || starting}

          >

            <Play size={18} />

            {starting

              ? "Starting..."

              : "Start monitoring"}

          </button>

        )}


        <button

          type="button"

          className="focus-secondary"

          onClick={stopMonitor}

          disabled={!running && !starting}

        >

          <Square size={18} />

          Stop camera

        </button>


        {floating && (

          <button

            type="button"

            className="focus-secondary"

            onClick={onOpen}

            aria-label="Open Live Monitor"

          >

            <Maximize2 size={17} />

          </button>

        )}

      </div>


      {/* AUDIO CONTROLS */}

      <label className="optimized-monitor-audio">

        <Volume2 size={19} />

        <input

          type="checkbox"

          checked={soundEnabled}

          onChange={event =>

            changeSound(event.target.checked)

          }

        />

        Enable audio reminders

      </label>


      {!floating && (

        <div className="monitor-audio-test">

          <button

            type="button"

            className="focus-secondary"

            onClick={testAudio}

          >

            <Volume2 size={18} />

            Test audio

          </button>

        </div>

      )}


      {/* AUDIO STATUS */}

      {audioStatus && (

        <p

          className="monitor-audio-success"

          role="status"

        >

          {audioStatus}

        </p>

      )}


      {/* AUDIO ERRORS */}

      {audioError && (

        <div

          className="focus-error"

          role="alert"

        >

          {audioError}

        </div>

      )}


      {/* CAMERA ERRORS */}

      {error && (

        <div

          className="focus-error"

          role="alert"

        >

          {error}

        </div>

      )}


      {/* PRIVACY INFORMATION */}

      {!floating && (

        <div className="optimized-monitor-privacy">

          <ShieldCheck size={26} />

          <p>

            Camera monitoring is voluntary.

            Frames are processed by the local backend.

            You can stop the camera or disable

            audio reminders at any time.

            Phone visibility does not necessarily

            indicate phone usage or distraction.

          </p>

        </div>

      )}


      {/* PRIVATE FOCUS INSIGHTS */}

      {!floating && (

        <FocusInsights

          stats={focusTracking.stats}

          warningCount={warningCount}

        />

      )}


      {/* SAVE COMPLETED PERSONAL SESSION */}

      {visible &&

        !running &&

        !starting &&

        completedSession && (

          <SaveFocusSession

            key={completedSession.key}

            stats={completedSession.stats}

            warningCount={
              completedSession.warningCount
            }

            token={token}

          />

      )}

    </section>

  );

}
