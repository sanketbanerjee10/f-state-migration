import { THREE_ARENA_CONFIG } from './ThreeArenaConfig';

export const THIRD_PERSON_CAMERA_CONFIG = {
  playerHeight: 44,
  distanceMultiplier: 4,
  heightMultiplier: 2.2,
  shoulderMultiplier: 0,
  downwardPitchDegrees: 15,
  engagementDistance: 260,
  playerScreenLowerOffsetMultiplier: 0.18,
  cameraFollowPositionResponse: 24,
  cameraPositionNearLimitMultiplier: 1.5,
  pointerLockMouseSensitivity: 0.0025,
  touchTurnSensitivity: 0.006,
  portraitFovDegrees: 66,
  portraitAspectRatio: 0.8,
} as const;

export function getThirdPersonCameraDistances() {
  const height = THIRD_PERSON_CAMERA_CONFIG.playerHeight;
  return {
    distance: height * THIRD_PERSON_CAMERA_CONFIG.distanceMultiplier,
    height: height * THIRD_PERSON_CAMERA_CONFIG.heightMultiplier,
    shoulder: height * THIRD_PERSON_CAMERA_CONFIG.shoulderMultiplier,
  };
}

export const THIRD_PERSON_AIM_POINT_HEIGHT =
  THIRD_PERSON_CAMERA_CONFIG.playerHeight * 0.5;
export const THIRD_PERSON_PIXEL_RATIO_LIMIT =
  THREE_ARENA_CONFIG.maxPixelRatio;

export function normalizeThirdPersonYaw(yaw: number): number {
  const fullTurn = Math.PI * 2;
  return ((yaw + Math.PI) % fullTurn + fullTurn) % fullTurn - Math.PI;
}

export function getThirdPersonRelativeMovement(
  yaw: number,
  forwardAmount: number,
  rightAmount: number,
): { x: number; y: number } {
  const forwardX = Math.cos(yaw);
  const forwardY = Math.sin(yaw);
  const rightX = -forwardY;
  const rightY = forwardX;
  const worldX = forwardX * forwardAmount + rightX * rightAmount;
  const worldY = forwardY * forwardAmount + rightY * rightAmount;
  const magnitude = Math.hypot(worldX, worldY);
  if (magnitude <= 1) return { x: worldX, y: worldY };
  return { x: worldX / magnitude, y: worldY / magnitude };
}

export function getThirdPersonLookTarget(
  playerWorldX: number,
  playerWorldZ: number,
  yaw: number,
  aimHeight = THIRD_PERSON_AIM_POINT_HEIGHT,
  distance = 1000,
): { x: number; y: number; z: number } {
  return {
    x: playerWorldX + Math.cos(yaw) * distance,
    y: aimHeight,
    z: playerWorldZ + Math.sin(yaw) * distance,
  };
}

export function getThirdPersonMuzzlePosition(
  playerWorldX: number,
  playerWorldZ: number,
  yaw: number,
): { x: number; y: number; z: number } {
  return {
    x: playerWorldX + Math.cos(yaw) * 17,
    y: THIRD_PERSON_AIM_POINT_HEIGHT,
    z: playerWorldZ + Math.sin(yaw) * 17,
  };
}
