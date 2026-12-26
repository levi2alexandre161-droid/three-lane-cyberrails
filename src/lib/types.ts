export type BadgeKind = "verified" | "creator" | "admin";

export interface MapRow {
  id: string;
  name: string;
  sky_color: string;
  fog_color: string;
  ground_color: string;
  accent_color: string;
  train_color: string;
  speed_mul: number;
  is_free: boolean;
  published: boolean;
  created_at: string;
}

export interface Profile {
  display_name: string;
  email: string | null;
  coins: number;
  best_time_ms: number;
  runs_count: number;
  equipped_skin: string;
  equipped_map: string | null;
  equipped_trail: string | null;
  owned_skins: string[];
  owned_maps: string[];
  owned_trails: string[];
  christmas_tokens: number;
  owned_capes?: string[];
  owned_stars?:string[];
  equipped_star?:string|null;
  equipped_cape?: string | null;
  owned_holiday_badges?: string[];
  equipped_badge?: string | null;
  created_at: string;
}

export interface CodeRow {
  id: string;
  code: string;
  reward_coins: number;
  reward_tokens: number;
  reward_skin: string | null;
  reward_skins: string[];
  reward_capes: string[];
  reward_trails: string[];
  created_by: string | null;
  reward_map: string | null;
  expires_at: string | null;
  max_uses: number | null;
  uses: number;
  active: boolean;
  created_at: string;
}

export interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  active: boolean;
  created_at: string;
}

export interface AdminPlayer {
  id: string;
  display_name: string;
  email: string;
  coins: number;
  best_time_ms: number;
  runs_count: number;
  badges: BadgeKind[];
  skins: string[];
}
