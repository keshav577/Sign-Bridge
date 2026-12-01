/**
 * @fileoverview Shared measurements for the SignBridge character.
 *
 * Everything is measured in SVG units. The drawing area ("viewBox") is
 * 580 wide and 612 tall, and the character is centred on x = CX.
 * Both the drawing code (characterRig.js) and the sign-to-pose code
 * (signPoses.js) read these numbers so the two always agree.
 */

export const VIEWBOX = { x: 207, y: -6, w: 580, h: 612 };

export const CX = 497; //            centre line of the body
export const SHOULDER_Y = 330; //    height of both shoulder joints
export const SHOULDER_DX = 104; //   shoulder distance from the centre line
export const UPPER_ARM = 128; //     shoulder -> elbow
export const FOREARM = 124; //       elbow -> wrist
export const PALM_OFFSET = 40; //    wrist -> centre of the palm (before HAND_SCALE)
export const HAND_SCALE = 1.14; //   overall size of the hands relative to the drawing

// The dictionary stores hand positions as small numbers around the chest:
//   x: -0.3 .. 0.3  (positive = towards the signer's right-hand side)
//   y: -0.35 (forehead) .. 0 (chest) .. 0.2 (stomach)
//   z:  0 (close to body) .. 0.4 (stretched towards the viewer)
export const MAP = {
  kx: 420,
  ky: 740,
  chestY: 410,
  zScale: 0.8,
  zDrop: 45,
};

/** Resting palm centres (hands relaxed in front of the stomach). */
export const REST_POS = {
  R: { x: CX - 78, y: 528 },
  L: { x: CX + 78, y: 528 },
};
