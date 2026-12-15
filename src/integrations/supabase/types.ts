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
      salon_invites: {
        Row: {
          created_at: string
          created_by: string
          display_name: string
          email: string
          id: string
          permissions: NonNullable<Json>
          professional_id: string | null
          role: string
          salon_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          display_name?: string
          email: string
          id?: string
          permissions?: NonNullable<Json>
          professional_id?: string | null
          role: string
          salon_id: string
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          display_name?: string
          email?: string
          id?: string
          permissions?: NonNullable<Json>
          professional_id?: string | null
          role?: string
          salon_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "salon_invites_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
        ]
      }
      salon_members: {
        Row: {
          created_at: string
          display_name: string
          email: string
          permissions: NonNullable<Json>
          professional_id: string | null
          role: string
          salon_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          email?: string
          permissions?: NonNullable<Json>
          professional_id?: string | null
          role: string
          salon_id: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          display_name?: string
          email?: string
          permissions?: NonNullable<Json>
          professional_id?: string | null
          role?: string
          salon_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "salon_members_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: false
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
        ]
      }
      salon_workspace: {
        Row: {
          payload: NonNullable<Json>
          salon_id: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          payload: NonNullable<Json>
          salon_id: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          payload?: NonNullable<Json>
          salon_id?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "salon_workspace_salon_id_fkey"
            columns: ["salon_id"]
            isOneToOne: true
            referencedRelation: "salons"
            referencedColumns: ["id"]
          },
        ]
      }
      salons: {
        Row: {
          address: string
          created_at: string
          id: string
          name: string
          phone: string
          tagline: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          created_at?: string
          id?: string
          name: string
          phone?: string
          tagline?: string
          updated_at?: string
        }
        Update: {
          address?: string
          created_at?: string
          id?: string
          name?: string
          phone?: string
          tagline?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_manage_salon_access: {
        Args: { p_salon_id: string }
        Returns: boolean
      }
      cancel_salon_invitation: {
        Args: { p_invite_id: string }
        Returns: undefined
      }
      create_salon_workspace: { Args: { p_payload: Json }; Returns: string }
      effective_salon_permissions: {
        Args: { p_salon_id: string }
        Returns: Json
      }
      get_salon_workspace: { Args: { p_salon_id: string }; Returns: Json }
      has_salon_permission: {
        Args: { p_permission: string; p_salon_id: string }
        Returns: boolean
      }
      is_salon_member: { Args: { p_salon_id: string }; Returns: boolean }
      list_salon_members: {
        Args: { p_salon_id: string }
        Returns: {
          created_at: string
          display_name: string
          email: string
          member_id: string
          permissions: Json
          professional_id: string
          role: string
          status: string
        }[]
      }
      my_salon_memberships: {
        Args: Record<PropertyKey, never>
        Returns: {
          permissions: Json
          professional_id: string
          role: string
          salon_id: string
          salon_name: string
        }[]
      }
      prepare_salon_invitation: {
        Args: {
          p_display_name: string
          p_email: string
          p_permissions: Json
          p_professional_id?: string
          p_role: string
          p_salon_id: string
        }
        Returns: Json
      }
      save_salon_workspace: {
        Args: {
          p_expected_version: number
          p_payload: Json
          p_salon_id: string
        }
        Returns: number
      }
      update_salon_member: {
        Args: {
          p_permissions: Json
          p_professional_id?: string
          p_role: string
          p_salon_id: string
          p_status: string
          p_user_id: string
        }
        Returns: undefined
      }
      valid_charm_permissions: {
        Args: { p_permissions: Json }
        Returns: boolean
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
