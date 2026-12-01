"use client";
import { useEffect, useRef, useState } from "react";
import { HolisticTracker } from "./holisticTracker";
import { SignRecognizer } from "./signRecognizer";
import { getSharedModel } from "./signClassifier";

/* =====================================================================
   useSignCamera
   One place that runs the webcam, the MediaPipe hand tracker and the
   sign recognizer. Both the "Sign Recognition" page and the "Live" page use it,
   so the camera code is not copied twice.

   Usage:
     const cam = useSignCamera({ mode: "words", onEvents });
     <video ref={cam.videoRef} />  <canvas ref={cam.canvasRef} />
     cam.start();  cam.stop();

   cam.live   = what is happening right now (hint, candidate sign, hold progress ...)
   onEvents   = called with a list of events: { type: "sign" | "pause" | "unknown-motion", ... }
   ===================================================================== */

const EMPTY_LIVE = { status: "off", hint: "", candidate: null, closest: null, holdProgress: 0, handCount: 0, brightness: null };

export function useSignCamera({ mode = "words", onEvents } = {}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const trackerRef = useRef(null);
  const recognizerRef = useRef(null);
  const modelRef = useRef(null);
  const rafRef = useRef(null);
  const sessionRef = useRef(0);
  const onEventsRef = useRef(onEvents);
  const modeRef = useRef(mode);
  const lastUiRef = useRef(0);
  const frameCountRef = useRef(0);
  const brightnessRef = useRef(null);

  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingText, setLoadingText] = useState("");
  const [error, setError] = useState("");
  const [live, setLive] = useState(EMPTY_LIVE);
  const [modelVersion, setModelVersion] = useState(0);

  // keep the newest callback without restarting the camera
  useEffect(() => {
    onEventsRef.current = onEvents;
  });

  // the shared model (trained signs) + re-render when training changes
  useEffect(() => {
    const model = getSharedModel();
    modelRef.current = model;
    setModelVersion(model.version);
    const off = model.subscribe(() => setModelVersion((v) => v + 1));
    return () => {
      off();
    };
  }, []);

  // recognition mode (words / letters)
  useEffect(() => {
    modeRef.current = mode;
    recognizerRef.current?.setMode(mode);
  }, [mode]);

  // stop everything when the page is closed
  useEffect(() => {
    return () => stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function start() {
    setError("");
    setLoading(true);
    setLoadingText("Requesting webcam access...");
    const session = ++sessionRef.current;

    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera requires HTTPS or localhost.");
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 30 } },
        audio: false,
      });

      if (session !== sessionRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setLoadingText("Loading the hand-tracking AI model...");
      if (!trackerRef.current) trackerRef.current = new HolisticTracker();
      await trackerRef.current.init(canvasRef.current);
      if (session !== sessionRef.current) return;

      modelRef.current = modelRef.current || getSharedModel();
      recognizerRef.current = new SignRecognizer({ model: modelRef.current, mode: modeRef.current });
      frameCountRef.current = 0;

      setRunning(true);
      rafRef.current = requestAnimationFrame(loop);
    } catch (err) {
      if (session !== sessionRef.current) return;
      const msg = err?.name === "NotAllowedError" ? "Camera permission was blocked. Allow the camera in the browser address bar." : err?.message || "Could not access the camera.";
      setError(msg);
      stop();
    } finally {
      if (session === sessionRef.current) setLoading(false);
    }
  }

  function stop() {
    sessionRef.current++;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;

    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    trackerRef.current?.close();
    recognizerRef.current?.cancelCapture();

    const canvas = canvasRef.current;
    if (canvas) canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);

    setRunning(false);
    setLoading(false);
    setLive(EMPTY_LIVE);
  }

  function loop() {
    const video = videoRef.current;
    const tracker = trackerRef.current;
    const recognizer = recognizerRef.current;
    if (!video || !tracker || !recognizer) return;

    const now = performance.now();
    const det = tracker.detect(video, now);

    // only work on a NEW camera picture
    if (det.fresh) {
      tracker.draw(canvasRef.current, video, det.landmarks);
      frameCountRef.current++;
      if (frameCountRef.current % 20 === 1) brightnessRef.current = tracker.estimateBrightness(video);

      const result = recognizer.processFrame({ hands: det.hands, now, aspect: det.aspect });

      if (result.events.length && onEventsRef.current) {
        onEventsRef.current(result.events);
      }

      // update the screen about 10 times per second (not 60) to keep the page smooth
      if (now - lastUiRef.current > 100 || result.events.length) {
        lastUiRef.current = now;
        setLive({
          status: result.status,
          hint: result.hint,
          candidate: result.candidate,
          closest: result.closest,
          holdProgress: result.holdProgress,
          handCount: result.handCount,
          brightness: brightnessRef.current,
        });
      }
    }

    rafRef.current = requestAnimationFrame(loop);
  }

  return {
    videoRef,
    canvasRef,
    recognizerRef,
    modelRef,
    running,
    loading,
    loadingText,
    error,
    live,
    modelVersion,
    start,
    stop,
  };
}
