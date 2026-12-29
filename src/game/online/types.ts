import type { MapRow } from "@/lib/types";
export interface SocialProfile {
  uid: string;
  code: string;
  name: string;
  skin: string;
  best: number;
}
export interface FriendRequest {
  id: string;
  from: string;
  to: string;
  members: string[];
  status: "pending" | "accepted" | "declined";
}
export interface DuelPlayer {
  name: string;
  skin: string;
  ready: boolean;
  connected: boolean;
  courseVersion?: 2;
}
export interface GhostState {
  x?: number;
  roll?: number;
  speed?: number;
  lane: number;
  y: number;
  distance: number;
  score: number;
  mode: "run" | "air" | "slide" | "dead";
  finished: boolean;
}
export interface DuelRoom {
  host: string;
  guest?: string;
  seed: number;
  map: MapRow;
  createdAt: number;
  startAt?: number;
  mapVotes?: Record<string, "room" | "central">;
  spectateConsent?: Record<string, boolean>;
  players: Record<string, DuelPlayer>;
  states?: Record<string, GhostState>;
  result?: { winner: string; bonus: number; status: "paid" | "draw" };
}
