export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      announcements: {
        Row: {
          active: boolean
          body: string
          created_at: string
          id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          body?: string
          created_at?: string
          id?: string
          title: string
        }
        Update: {
          active?: boolean
          body?: string
          created_at?: string
          id?: string
          title?: string
        }
        Relationships: []
      }
      code_redemptions: {
        Row: {
          code_id: string
          redeemed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code_id: string
          redeemed_at?: string
          user_id: string
        }
        Update: {
          code_id?: string
          redeemed_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "code_redemptions_code_id_fkey"
            columns: ["code_id"]
            isOneToOne: false
            referencedRelation: "codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "code_redemptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "code_redemptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      codes: {
        Row: {
          active: boolean
          code: string
          created_at: string
          expires_at: string | null
          id: string
          max_uses: number | null
          reward_coins: number
          reward_map: string | null
          reward_skin: string | null
          uses: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          expires_at?: string | null
          id?: string
          max_uses?: number | null
          reward_coins?: number
          reward_map?: string | null
          reward_skin?: string | null
          uses?: number
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          max_uses?: number | null
          reward_coins?: number
          reward_map?: string | null
          reward_skin?: string | null
          uses?: number
        }
        Relationships: [
          {
            foreignKeyName: "codes_reward_map_fkey"
            columns: ["reward_map"]
            isOneToOne: false
            referencedRelation: "maps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "codes_reward_skin_fkey"
            columns: ["reward_skin"]
            isOneToOne: false
            referencedRelation: "skins"
            referencedColumns: ["id"]
          },
        ]
      }
      maps: {
        Row: {
          accent_color: string
          created_at: string
          fog_color: string
          ground_color: string
          id: string
          is_free: boolean
          name: string
          published: boolean
          sky_color: string
          speed_mul: number
          train_color: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          created_at?: string
          fog_color?: string
          ground_color?: string
          id?: string
          is_free?: boolean
          name: string
          published?: boolean
          sky_color?: string
          speed_mul?: number
          train_color?: string
        }
        Update: {
          accent_color?: string
          created_at?: string
          fog_color?: string
          ground_color?: string
          id?: string
          is_free?: boolean
          name?: string
          published?: boolean
          sky_color?: string
          speed_mul?: number
          train_color?: string
        }
        Relationships: []
      }
      owned_maps: {
        Row: {
          acquired_at: string
          map_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acquired_at?: string
          map_id: string
          user_id: string
        }
        Update: {
          acquired_at?: string
          map_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "owned_maps_map_id_fkey"
            columns: ["map_id"]
            isOneToOne: false
            referencedRelation: "maps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owned_maps_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owned_maps_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      owned_skins: {
        Row: {
          acquired_at: string
          skin_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acquired_at?: string
          skin_id: string
          user_id: string
        }
        Update: {
          acquired_at?: string
          skin_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "owned_skins_skin_id_fkey"
            columns: ["skin_id"]
            isOneToOne: false
            referencedRelation: "skins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owned_skins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owned_skins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      player_badges: {
        Row: {
          badge: Database["public"]["Enums"]["badge_kind"]
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge: Database["public"]["Enums"]["badge_kind"]
          created_at?: string
          user_id: string
        }
        Update: {
          badge?: Database["public"]["Enums"]["badge_kind"]
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          best_time_ms: number
          coins: number
          created_at: string
          display_name: string
          equipped_map: string | null
          equipped_skin: string
          equipped_trail: string | null
          id: string
          runs_count: number
        }
        ComputedFields: never
        Insert: {
          best_time_ms?: number
          coins?: number
          created_at?: string
          display_name: string
          equipped_map?: string | null
          equipped_skin?: string
          equipped_trail?: string | null
          id: string
          runs_count?: number
        }
        Update: {
          best_time_ms?: number
          coins?: number
          created_at?: string
          display_name?: string
          equipped_map?: string | null
          equipped_skin?: string
          equipped_trail?: string | null
          id?: string
          runs_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "profiles_equipped_map_fkey"
            columns: ["equipped_map"]
            isOneToOne: false
            referencedRelation: "maps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_equipped_skin_fkey"
            columns: ["equipped_skin"]
            isOneToOne: false
            referencedRelation: "skins"
            referencedColumns: ["id"]
          },
        ]
      }
      runs: {
        Row: {
          duration_ms: number | null
          finished_at: string | null
          id: string
          reward: number | null
          started_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          duration_ms?: number | null
          finished_at?: string | null
          id?: string
          reward?: number | null
          started_at?: string
          user_id: string
        }
        Update: {
          duration_ms?: number | null
          finished_at?: string | null
          id?: string
          reward?: number | null
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "runs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "runs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "ranking"
            referencedColumns: ["id"]
          },
        ]
      }
      skins: {
        Row: {
          id: string
          name: string
          price: number
          purchasable: boolean
          sort: number
        }
        ComputedFields: never
        Insert: {
          id: string
          name: string
          price?: number
          purchasable?: boolean
          sort?: number
        }
        Update: {
          id?: string
          name?: string
          price?: number
          purchasable?: boolean
          sort?: number
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      ranking: {
        Row: {
          best_time_ms: number | null
          display_name: string | null
          equipped_skin: string | null
          id: string | null
          position: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "profiles_equipped_skin_fkey"
            columns: ["equipped_skin"]
            isOneToOne: false
            referencedRelation: "skins"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      admin_grant_coins: {
        Args: { _amount: number; _user: string }
        Returns: number
      }
      admin_grant_map: {
        Args: { _map: string; _user: string }
        Returns: undefined
      }
      admin_grant_skin: {
        Args: { _skin: string; _user: string }
        Returns: undefined
      }
      admin_search_players: {
        Args: { _q: string }
        Returns: {
          badges: string[]
          best_time_ms: number
          coins: number
          created_at: string
          display_name: string
          email: string
          id: string
          runs_count: number
          skins: string[]
        }[]
      }
      buy_skin: { Args: { _skin: string }; Returns: number }
      equip_map: { Args: { _map: string }; Returns: undefined }
      equip_skin: { Args: { _skin: string }; Returns: undefined }
      equip_trail: { Args: { _trail: string }; Returns: undefined }
      finish_run: {
        Args: { _duration_ms: number; _run: string }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      redeem_code: { Args: { _code: string }; Returns: Json }
      set_display_name: { Args: { _name: string }; Returns: undefined }
      start_run: { Args: Record<PropertyKey, never>; Returns: string }
    }
    Enums: {
      app_role: "admin" | "user"
      badge_kind: "verified" | "creator" | "admin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
      badge_kind: ["verified", "creator", "admin"],
    },
  },
} as const
