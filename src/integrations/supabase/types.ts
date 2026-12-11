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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      ipam_admin_audit: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          id: number
          subject_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          id?: never
          subject_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          id?: never
          subject_id?: string
        }
        Relationships: []
      }
      ipam_allocations: {
        Row: {
          address: unknown
          created_at: string
          hostname: string
          id: string
          notes: string
          status: string
          subnet_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address: unknown
          created_at?: string
          hostname?: string
          id?: string
          notes?: string
          status?: string
          subnet_id: string
          user_id?: string
        }
        Update: {
          address?: unknown
          created_at?: string
          hostname?: string
          id?: string
          notes?: string
          status?: string
          subnet_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ipam_allocations_subnet_id_fkey"
            columns: ["subnet_id"]
            isOneToOne: false
            referencedRelation: "ipam_subnets"
            referencedColumns: ["id"]
          },
        ]
      }
      ipam_licenses: {
        Row: {
          email: string
          id: string
          issued_at: string
          issued_by: string
          paid_until: string | null
          redeemed_at: string | null
          revoked_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          email: string
          id?: string
          issued_at?: string
          issued_by: string
          paid_until?: string | null
          redeemed_at?: string | null
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          email?: string
          id?: string
          issued_at?: string
          issued_by?: string
          paid_until?: string | null
          redeemed_at?: string | null
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      ipam_memberships: {
        Row: {
          active_session_id: string | null
          created_at: string
          email: string
          paid_until: string | null
          previous_status: string
          session_started_at: string | null
          status: string
          trial_ends_at: string
          trial_started_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_session_id?: string | null
          created_at?: string
          email: string
          paid_until?: string | null
          previous_status?: string
          session_started_at?: string | null
          status?: string
          trial_ends_at?: string
          trial_started_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active_session_id?: string | null
          created_at?: string
          email?: string
          paid_until?: string | null
          previous_status?: string
          session_started_at?: string | null
          status?: string
          trial_ends_at?: string
          trial_started_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ipam_roles: {
        Row: {
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          role?: string
          user_id: string
        }
        Update: {
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      ipam_subnets: {
        Row: {
          created_at: string
          id: string
          name: string
          network: unknown
          notes: string
          site: string
          user_id: string
          vlan: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          network: unknown
          notes?: string
          site?: string
          user_id?: string
          vlan?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          network?: unknown
          notes?: string
          site?: string
          user_id?: string
          vlan?: number | null
        }
        Relationships: []
      }
      monitor_checks: {
        Row: {
          checked_at: string
          error: string | null
          id: number
          latency_ms: number | null
          monitor_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          error?: string | null
          id?: number
          latency_ms?: number | null
          monitor_id: string
          status: string
        }
        Update: {
          checked_at?: string
          error?: string | null
          id?: number
          latency_ms?: number | null
          monitor_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "monitor_checks_monitor_id_fkey"
            columns: ["monitor_id"]
            isOneToOne: false
            referencedRelation: "wan_monitors"
            referencedColumns: ["id"]
          },
        ]
      }
      monitor_events: {
        Row: {
          created_at: string
          error: string | null
          from_status: string | null
          id: number
          latency_ms: number | null
          monitor_id: string
          to_status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          from_status?: string | null
          id?: number
          latency_ms?: number | null
          monitor_id: string
          to_status: string
        }
        Update: {
          created_at?: string
          error?: string | null
          from_status?: string | null
          id?: number
          latency_ms?: number | null
          monitor_id?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "monitor_events_monitor_id_fkey"
            columns: ["monitor_id"]
            isOneToOne: false
            referencedRelation: "wan_monitors"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_questions: {
        Row: {
          category: string
          correct_option: string
          created_at: string
          explanation: string
          id: string
          options: NonNullable<Json>
          question_text: string
          topic: string | null
          topic_order: number | null
        }
        ComputedFields: never
        Insert: {
          category: string
          correct_option: string
          created_at?: string
          explanation: string
          id?: string
          options: NonNullable<Json>
          question_text: string
          topic?: string | null
          topic_order?: number | null
        }
        Update: {
          category?: string
          correct_option?: string
          created_at?: string
          explanation?: string
          id?: string
          options?: NonNullable<Json>
          question_text?: string
          topic?: string | null
          topic_order?: number | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
        }
        Relationships: []
      }
      site_hit_days: {
        Row: {
          day: string
          hits: number
        }
        ComputedFields: never
        Insert: {
          day: string
          hits?: number
        }
        Update: {
          day?: string
          hits?: number
        }
        Relationships: []
      }
      site_visitor_days: {
        Row: {
          created_at: string
          day: string
          visitor_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          visitor_hash: string
        }
        Update: {
          created_at?: string
          day?: string
          visitor_hash?: string
        }
        Relationships: []
      }
      user_limits: {
        Row: {
          created_at: string
          max_monitors: number
          retention_days: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          max_monitors?: number
          retention_days?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          max_monitors?: number
          retention_days?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wan_monitors: {
        Row: {
          created_at: string
          enabled: boolean
          expires_at: string | null
          host: string
          id: string
          label: string
          last_checked_at: string | null
          last_error: string | null
          last_latency_ms: number | null
          last_status: string | null
          last_status_change_at: string | null
          port: number
          probe_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          expires_at?: string | null
          host: string
          id?: string
          label: string
          last_checked_at?: string | null
          last_error?: string | null
          last_latency_ms?: number | null
          last_status?: string | null
          last_status_change_at?: string | null
          port?: number
          probe_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          expires_at?: string | null
          host?: string
          id?: string
          label?: string
          last_checked_at?: string | null
          last_error?: string | null
          last_latency_ms?: number | null
          last_status?: string | null
          last_status_change_at?: string | null
          port?: number
          probe_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_list_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          email: string
          id: string
          is_admin: boolean
          max_monitors: number
          monitor_count: number
          retention_days: number
        }[]
      }
      get_interview_exam: {
        Args: { _per_topic?: number }
        Returns: {
          category: string
          correct_option: string
          created_at: string
          explanation: string
          id: string
          options: NonNullable<Json>
          question_text: string
          topic: string | null
          topic_order: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "practice_questions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_random_practice_questions: {
        Args: { _category: string; _limit?: number }
        Returns: {
          category: string
          correct_option: string
          created_at: string
          explanation: string
          id: string
          options: NonNullable<Json>
          question_text: string
          topic: string | null
          topic_order: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "practice_questions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_site_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      get_user_limits: {
        Args: { _user_id: string }
        Returns: {
          max_monitors: number
          retention_days: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      ipam_access_status: { Args: Record<PropertyKey, never>; Returns: Json }
      ipam_admin_issue_license: {
        Args: { target: string; until_at?: string }
        Returns: Json
      }
      ipam_admin_licenses: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          id: string
          issued_at: string
          issued_by: string
          paid_until: string | null
          redeemed_at: string | null
          revoked_at: string | null
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "ipam_licenses"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      ipam_admin_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_session_id: string | null
          created_at: string
          email: string
          paid_until: string | null
          previous_status: string
          session_started_at: string | null
          status: string
          trial_ends_at: string
          trial_started_at: string
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "ipam_memberships"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      ipam_admin_revoke_license: {
        Args: { license_id: string }
        Returns: undefined
      }
      ipam_admin_set_access: {
        Args: { action: string; target: string; until_at?: string }
        Returns: undefined
      }
      ipam_claim_session: { Args: Record<PropertyKey, never>; Returns: Json }
      ipam_has_access: { Args: Record<PropertyKey, never>; Returns: boolean }
      ipam_is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      ipam_redeem_license: { Args: { license_id: string }; Returns: Json }
      ipam_restore_backup: {
        Args: { payload: Json; replace_existing?: boolean }
        Returns: Json
      }
      ipam_session_valid: { Args: Record<PropertyKey, never>; Returns: boolean }
      record_site_hit: { Args: { _visitor_hash: string }; Returns: undefined }
    }
    Enums: {
      app_role: "admin" | "user"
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
    },
  },
} as const
