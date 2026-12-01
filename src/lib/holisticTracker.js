/**
 * @fileoverview MediaPipe Vision Tracking Module
 *
 * Wraps @mediapipe/tasks-vision HandLandmarker for real-time two-hand tracking.
 *
 * What this wrapper adds on top of MediaPipe:
 *   - never sends the same camera frame twice (saves CPU, avoids duplicate timestamps)
 *   - always sends strictly increasing timestamps (MediaPipe throws an error otherwise)
 *   - returns BOTH the picture coordinates (for movement) and the metric 3D "world"
 *     coordinates (for hand shape), already corrected for the camera's width/height ratio
 *   - measures how bright the picture is, so the app can say "add more light"
 *
 * @module holisticTracker
 */

const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const HAND_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

export class HolisticTracker {
  constructor() {
    this.visionModule = null;
    this.handLandmarker = null;
    this.drawingUtils = null;
    this.initialized = false;
    this.isLoading = false;
    this.lastVideoTime = -1;
    this.lastTimestamp = 0;
    this.lastResult = { hands: [], landmarks: [], handednesses: [], aspect: 4 / 3, fresh: false };
    this.lumaCanvas = null;
  }

  /**
   * Initializes MediaPipe FilesetResolver and HandLandmarker (supporting 2 hands).
   *
   * @param {HTMLCanvasElement} [canvasElement] - Optional canvas for drawing landmarks.
   */
  async init(canvasElement = null) {
    if (this.initialized) return;
    if (this.isLoading) return;
    this.isLoading = true;

    try {
      this.visionModule = await import("@mediapipe/tasks-vision");
      const { FilesetResolver, HandLandmarker, DrawingUtils } = this.visionModule;

      const fileset = await FilesetResolver.forVisionTasks(WASM_URL);

      const createLandmarker = (delegate) =>
        HandLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: HAND_MODEL_URL,
            delegate,
          },
          runningMode: "VIDEO",
          numHands: 2,
          minHandDetectionConfidence: 0.6,
          minHandPresenceConfidence: 0.6,
          minTrackingConfidence: 0.6,
        });

      try {
        this.handLandmarker = await createLandmarker("GPU");
      } catch (gpuError) {
        console.warn("GPU delegate unavailable, falling back to CPU for hand tracking", gpuError);
        this.handLandmarker = await createLandmarker("CPU");
      }

      if (canvasElement) {
        const ctx = canvasElement.getContext("2d");
        if (ctx) {
          this.drawingUtils = new DrawingUtils(ctx);
        }
      }

      this.lastVideoTime = -1;
      this.lastTimestamp = 0;
      this.initialized = true;
    } finally {
      this.isLoading = false;
    }
  }

  /**
   * Detects hands in the current video frame.
   *
   * @param {HTMLVideoElement} videoElement
   * @param {number} timestamp - performance.now()
   * @returns {{
   *   hands: Array<{label:string, score:number, image:Array<{x,y,z}>, world:Array<{x,y,z}>}>,
   *   landmarks: Array,
   *   handednesses: Array,
   *   aspect: number,
   *   fresh: boolean
   * }}
   *   fresh = true only when this is a NEW camera frame. Skip processing when it is false.
   */
  detect(videoElement, timestamp) {
    const empty = { hands: [], landmarks: [], handednesses: [], aspect: 4 / 3, fresh: false };
    if (!this.handLandmarker || !videoElement || videoElement.readyState < 2) return empty;

    // same camera picture as last time: reuse the old answer
    if (videoElement.currentTime === this.lastVideoTime) {
      return { ...this.lastResult, fresh: false };
    }
    this.lastVideoTime = videoElement.currentTime;

    const ts = Math.max(timestamp, this.lastTimestamp + 1); // must always increase
    this.lastTimestamp = ts;

    try {
      const result = this.handLandmarker.detectForVideo(videoElement, ts);
      const aspect = (videoElement.videoWidth || 640) / (videoElement.videoHeight || 480);
      const raw = result.landmarks || [];
      const worlds = result.worldLandmarks || [];
      const handed = result.handednesses || result.handedness || [];

      const hands = raw.map((lm, i) => ({
        label: handed[i]?.[0]?.categoryName || "Right",
        score: handed[i]?.[0]?.score ?? 1,
        // picture coordinates stretched to a square scale: x * aspect, so distances are not distorted
        image: lm.map((p) => ({ x: p.x * aspect, y: p.y, z: (p.z || 0) * aspect })),
        // metric 3D coordinates in meters. Falls back to the picture coordinates if missing.
        world: (worlds[i] || lm.map((p) => ({ x: p.x * aspect, y: p.y, z: (p.z || 0) * aspect }))).map((p) => ({ x: p.x, y: p.y, z: p.z || 0 })),
      }));

      this.lastResult = { hands, landmarks: raw, handednesses: handed, aspect, fresh: true };
      return this.lastResult;
    } catch (err) {
      console.warn("MediaPipe detection error:", err);
      return empty;
    }
  }

  /**
   * Average brightness of the picture (0 = black, 255 = white).
   * Below about 55 the hand tracking becomes unreliable.
   */
  estimateBrightness(videoElement) {
    try {
      if (!videoElement || videoElement.readyState < 2) return null;
      if (!this.lumaCanvas) {
        this.lumaCanvas = document.createElement("canvas");
        this.lumaCanvas.width = 32;
        this.lumaCanvas.height = 24;
      }
      const ctx = this.lumaCanvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(videoElement, 0, 0, 32, 24);
      const data = ctx.getImageData(0, 0, 32, 24).data;
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      return sum / (data.length / 4);
    } catch {
      return null;
    }
  }

  /**
   * Draws hand landmarks and connections on the provided canvas.
   *
   * @param {HTMLCanvasElement} canvas
   * @param {HTMLVideoElement} video
   * @param {Array<Array<{x:number, y:number, z:number}>>} landmarkList raw MediaPipe landmarks
   * @param {{color?:string}} [style]
   */
  draw(canvas, video, landmarkList, style = {}) {
    if (!canvas || !video || !this.visionModule) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!landmarkList || !landmarkList.length) return;

    const { HandLandmarker, DrawingUtils } = this.visionModule;
    const drawing = this.drawingUtils || new DrawingUtils(ctx);

    for (const hand of landmarkList) {
      drawing.drawConnectors(hand, HandLandmarker.HAND_CONNECTIONS, {
        color: style.color || "#D1D5DB",
        lineWidth: 3,
      });
      drawing.drawLandmarks(hand, {
        color: "#FFFFFF",
        lineWidth: 1,
        radius: 4,
      });
    }
  }

  /**
   * Releases resources and memory.
   */
  close() {
    try {
      this.handLandmarker?.close();
    } catch {}
    this.handLandmarker = null;
    this.drawingUtils = null;
    this.initialized = false;
    this.lastVideoTime = -1;
  }
}
