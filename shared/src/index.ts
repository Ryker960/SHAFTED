export const ROOM_TICK_RATE = 20;
export const MAX_PLAYERS_PER_ROOM = 12;
export const MAX_DISPLAY_NAME_LENGTH = 24;

export interface Vector3Data {
  x: number;
  y: number;
  z: number;
}

export interface PlayerState {
  id: string;
  displayName: string;
  position: Vector3Data;
  yaw: number;
  jawOpen: number;
}

export type ClientMessage =
  | { type: "join"; displayName: string }
  | {
      type: "input";
      position: Vector3Data;
      yaw: number;
      jawOpen: number;
    };

export type ServerMessage =
  | { type: "welcome"; id: string; players: PlayerState[] }
  | { type: "snapshot"; players: PlayerState[] }
  | { type: "playerJoined"; player: PlayerState }
  | { type: "playerLeft"; id: string }
  | { type: "error"; message: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

export function parseClientMessage(value: unknown): ClientMessage | null {
  if (!isRecord(value) || typeof value.type !== "string") return null;

  if (value.type === "join") {
    if (typeof value.displayName !== "string") return null;
    return {
      type: "join",
      displayName: value.displayName
        .trim()
        .slice(0, MAX_DISPLAY_NAME_LENGTH)
        .replace(/[^\p{L}\p{N} _-]/gu, "") || "Miner"
    };
  }

  if (value.type === "input" && isRecord(value.position)) {
    const { x, y, z } = value.position;
    if (
      !isFiniteNumber(x) ||
      !isFiniteNumber(y) ||
      !isFiniteNumber(z) ||
      !isFiniteNumber(value.yaw) ||
      !isFiniteNumber(value.jawOpen)
    ) {
      return null;
    }
    return {
      type: "input",
      position: {
        x: Math.max(-1000, Math.min(1000, x)),
        y: Math.max(-100, Math.min(100, y)),
        z: Math.max(-1000, Math.min(1000, z))
      },
      yaw: value.yaw,
      jawOpen: Math.max(0, Math.min(1, value.jawOpen))
    };
  }

  return null;
}
