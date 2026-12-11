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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      assignments: {
        Row: {
          accepted_at: string | null
          assigned_by: string | null
          complaint_id: string
          completed_at: string | null
          created_at: string
          id: string
          is_active: boolean
          notes: string | null
          organization_id: string
          status: string
          technician_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          assigned_by?: string | null
          complaint_id: string
          completed_at?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          notes?: string | null
          organization_id: string
          status?: string
          technician_id: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          assigned_by?: string | null
          complaint_id?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          notes?: string | null
          organization_id?: string
          status?: string
          technician_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_assigned_by_org_fkey"
            columns: ["assigned_by", "organization_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "assignments_complaint_org_fkey"
            columns: ["complaint_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "complaints"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "assignments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_technician_org_fkey"
            columns: ["technician_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      attachments: {
        Row: {
          attachment_type: string
          complaint_id: string
          created_at: string
          id: string
          mime_type: string
          organization_id: string
          size_bytes: number
          storage_bucket: string
          storage_path: string
          update_id: string | null
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          attachment_type: string
          complaint_id: string
          created_at?: string
          id?: string
          mime_type: string
          organization_id: string
          size_bytes: number
          storage_bucket?: string
          storage_path: string
          update_id?: string | null
          uploaded_by: string
        }
        Update: {
          attachment_type?: string
          complaint_id?: string
          created_at?: string
          id?: string
          mime_type?: string
          organization_id?: string
          size_bytes?: number
          storage_bucket?: string
          storage_path?: string
          update_id?: string | null
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "attachments_complaint_org_fkey"
            columns: ["complaint_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "complaints"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "attachments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attachments_update_org_fkey"
            columns: ["update_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "complaint_updates"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "attachments_uploader_org_fkey"
            columns: ["uploaded_by", "organization_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      complaint_updates: {
        Row: {
          actor_id: string | null
          complaint_id: string
          created_at: string
          id: string
          is_internal: boolean
          message: string
          new_status: string | null
          old_status: string | null
          organization_id: string
          update_type: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          complaint_id: string
          created_at?: string
          id?: string
          is_internal?: boolean
          message: string
          new_status?: string | null
          old_status?: string | null
          organization_id: string
          update_type: string
        }
        Update: {
          actor_id?: string | null
          complaint_id?: string
          created_at?: string
          id?: string
          is_internal?: boolean
          message?: string
          new_status?: string | null
          old_status?: string | null
          organization_id?: string
          update_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "complaint_updates_actor_org_fkey"
            columns: ["actor_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "complaint_updates_complaint_org_fkey"
            columns: ["complaint_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "complaints"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "complaint_updates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      complaints: {
        Row: {
          ai_category: string | null
          ai_confidence: number | null
          ai_priority: string | null
          ai_summary: string | null
          category: string
          closed_at: string | null
          created_at: string
          department_id: string | null
          description: string
          due_at: string | null
          id: string
          location_id: string | null
          organization_id: string
          priority: string
          reporter_id: string
          resolved_at: string | null
          source: string
          status: string
          ticket_code: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_category?: string | null
          ai_confidence?: number | null
          ai_priority?: string | null
          ai_summary?: string | null
          category?: string
          closed_at?: string | null
          created_at?: string
          department_id?: string | null
          description: string
          due_at?: string | null
          id?: string
          location_id?: string | null
          organization_id: string
          priority?: string
          reporter_id: string
          resolved_at?: string | null
          source?: string
          status?: string
          ticket_code?: string
          title: string
          updated_at?: string
        }
        Update: {
          ai_category?: string | null
          ai_confidence?: number | null
          ai_priority?: string | null
          ai_summary?: string | null
          category?: string
          closed_at?: string | null
          created_at?: string
          department_id?: string | null
          description?: string
          due_at?: string | null
          id?: string
          location_id?: string | null
          organization_id?: string
          priority?: string
          reporter_id?: string
          resolved_at?: string | null
          source?: string
          status?: string
          ticket_code?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "complaints_department_org_fkey"
            columns: ["department_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "complaints_location_org_fkey"
            columns: ["location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "complaints_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "complaints_reporter_org_fkey"
            columns: ["reporter_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      departments: {
        Row: {
          code: string | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          organization_id: string
          sla_hours: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          organization_id: string
          sla_hours?: number
          updated_at?: string
        }
        Update: {
          code?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string
          sla_hours?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "departments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          comment: string | null
          complaint_id: string
          created_at: string
          id: string
          organization_id: string
          rating: number
          reporter_id: string
          resolved_confirmed: boolean
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          complaint_id: string
          created_at?: string
          id?: string
          organization_id: string
          rating: number
          reporter_id: string
          resolved_confirmed: boolean
        }
        Update: {
          comment?: string | null
          complaint_id?: string
          created_at?: string
          id?: string
          organization_id?: string
          rating?: number
          reporter_id?: string
          resolved_confirmed?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "feedback_complaint_org_fkey"
            columns: ["complaint_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "complaints"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "feedback_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_reporter_org_fkey"
            columns: ["reporter_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      locations: {
        Row: {
          building: string | null
          created_at: string
          floor: string | null
          id: string
          is_active: boolean
          name: string
          organization_id: string
          parent_location_id: string | null
          qr_token: string
          room_code: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          building?: string | null
          created_at?: string
          floor?: string | null
          id?: string
          is_active?: boolean
          name: string
          organization_id: string
          parent_location_id?: string | null
          qr_token?: string
          room_code?: string | null
          updated_at?: string
        }
        Update: {
          building?: string | null
          created_at?: string
          floor?: string | null
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string
          parent_location_id?: string | null
          qr_token?: string
          room_code?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "locations_parent_org_fkey"
            columns: ["parent_location_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      email_outbox: {
        Row: {
          accepted_at: string | null
          attempts: number
          complaint_id: string | null
          created_at: string
          event_type: string
          id: string
          idempotency_key: string
          last_error: string | null
          max_attempts: number
          next_attempt_at: string
          organization_id: string
          payload: Json
          preference_category: string
          provider: string
          provider_message_id: string | null
          recipient_email: string
          recipient_id: string | null
          status: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          attempts?: number
          complaint_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          idempotency_key: string
          last_error?: string | null
          max_attempts?: number
          next_attempt_at?: string
          organization_id: string
          payload?: Json
          preference_category: string
          provider?: string
          provider_message_id?: string | null
          recipient_email: string
          recipient_id?: string | null
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          attempts?: number
          complaint_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          idempotency_key?: string
          last_error?: string | null
          max_attempts?: number
          next_attempt_at?: string
          organization_id?: string
          payload?: Json
          preference_category?: string
          provider?: string
          provider_message_id?: string | null
          recipient_email?: string
          recipient_id?: string | null
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: []
      }
      notification_preferences: {
        Row: {
          alert_emails: boolean
          assignment_emails: boolean
          organization_id: string
          resolution_emails: boolean
          status_emails: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alert_emails?: boolean
          assignment_emails?: boolean
          organization_id: string
          resolution_emails?: boolean
          status_emails?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          alert_emails?: boolean
          assignment_emails?: boolean
          organization_id?: string
          resolution_emails?: boolean
          status_emails?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          complaint_id: string | null
          created_at: string
          dedupe_key: string | null
          id: string
          is_read: boolean
          organization_id: string
          read_at: string | null
          recipient_id: string
          title: string
          type: string
        }
        ComputedFields: never
        Insert: {
          body: string
          complaint_id?: string | null
          created_at?: string
          dedupe_key?: string | null
          id?: string
          is_read?: boolean
          organization_id: string
          read_at?: string | null
          recipient_id: string
          title: string
          type: string
        }
        Update: {
          body?: string
          complaint_id?: string | null
          created_at?: string
          dedupe_key?: string | null
          id?: string
          is_read?: boolean
          organization_id?: string
          read_at?: string | null
          recipient_id?: string
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_complaint_org_fkey"
            columns: ["complaint_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "complaints"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "notifications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_recipient_org_fkey"
            columns: ["recipient_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      organization_audit_logs: {
        Row: {
          action: string
          action_category: string
          actor_user_id: string | null
          created_at: string
          event_key: string | null
          id: string
          metadata: Json
          organization_id: string
          resource_id: string | null
          resource_type: string
          summary: string
        }
        ComputedFields: never
        Insert: {
          action: string
          action_category: string
          actor_user_id?: string | null
          created_at?: string
          event_key?: string | null
          id?: string
          metadata?: Json
          organization_id: string
          resource_id?: string | null
          resource_type: string
          summary: string
        }
        Update: {
          action?: string
          action_category?: string
          actor_user_id?: string | null
          created_at?: string
          event_key?: string | null
          id?: string
          metadata?: Json
          organization_id?: string
          resource_id?: string | null
          resource_type?: string
          summary?: string
        }
        Relationships: []
      }
      organization_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          department_id: string | null
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          organization_id: string
          revoked_at: string | null
          role: string
          token_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          department_id?: string | null
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          organization_id: string
          revoked_at?: string | null
          role: string
          token_hash: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          department_id?: string | null
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          organization_id?: string
          revoked_at?: string | null
          role?: string
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_invites_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_invites_dept_org_fkey"
            columns: ["department_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "organization_invites_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_invites_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          org_type: string
          settings: NonNullable<Json>
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          org_type?: string
          settings?: NonNullable<Json>
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          org_type?: string
          settings?: NonNullable<Json>
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          department_id: string | null
          email: string
          full_name: string
          id: string
          is_active: boolean
          organization_id: string | null
          phone: string | null
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          department_id?: string | null
          email?: string
          full_name?: string
          id: string
          is_active?: boolean
          organization_id?: string | null
          phone?: string | null
          role?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          department_id?: string | null
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          organization_id?: string | null
          phone?: string | null
          role?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_department_org_fkey"
            columns: ["department_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      organization_complaint_metrics: {
        Row: {
          active_complaints: number | null
          avg_resolution_hours: number | null
          high_priority_open: number | null
          organization_id: string | null
          overdue_complaints: number | null
          resolved_complaints: number | null
          total_complaints: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "complaints_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_organization_invite: { Args: { p_token: string }; Returns: Json }
      assign_complaint_technician: {
        Args: {
          p_complaint_id: string
          p_notes?: string
          p_technician_id: string
        }
        Returns: Json
      }
      dispatch_overdue_complaint_alerts: {
        Args: { p_organization_id?: string }
        Returns: number
      }
      get_admin_complaint_analytics: {
        Args: {
          p_end_exclusive?: string
          p_granularity?: string
          p_start_at?: string
        }
        Returns: Json
      }
      onboard_organization: {
        Args: { p_name: string; p_org_type?: string; p_slug: string }
        Returns: Json
      }
      respond_to_assignment: {
        Args: { p_assignment_id: string; p_decision: string; p_notes?: string }
        Returns: Json
      }
      transition_complaint_status: {
        Args: {
          p_complaint_id: string
          p_is_internal?: boolean
          p_message?: string
          p_next_status: string
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
