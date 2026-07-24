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
      activity_biometric_summary: {
        Row: {
          activity_concept_id: string | null
          created_at: string
          duration_seconds: number | null
          family_id: string
          hr_avg: number | null
          hr_baseline_delta: number | null
          hr_max: number | null
          id: string
          occurred_on: string
          planned_day_item_id: string | null
          planner_item_id: string | null
          readiness_cap: string | null
          sample_count: number
          spike_count: number
          stress_score: number | null
        }
        Insert: {
          activity_concept_id?: string | null
          created_at?: string
          duration_seconds?: number | null
          family_id: string
          hr_avg?: number | null
          hr_baseline_delta?: number | null
          hr_max?: number | null
          id?: string
          occurred_on: string
          planned_day_item_id?: string | null
          planner_item_id?: string | null
          readiness_cap?: string | null
          sample_count?: number
          spike_count?: number
          stress_score?: number | null
        }
        Update: {
          activity_concept_id?: string | null
          created_at?: string
          duration_seconds?: number | null
          family_id?: string
          hr_avg?: number | null
          hr_baseline_delta?: number | null
          hr_max?: number | null
          id?: string
          occurred_on?: string
          planned_day_item_id?: string | null
          planner_item_id?: string | null
          readiness_cap?: string | null
          sample_count?: number
          spike_count?: number
          stress_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_biometric_summary_activity_concept_id_fkey"
            columns: ["activity_concept_id"]
            isOneToOne: false
            referencedRelation: "activity_concepts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_biometric_summary_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_biometric_summary_planned_day_item_id_fkey"
            columns: ["planned_day_item_id"]
            isOneToOne: false
            referencedRelation: "planned_day_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_biometric_summary_planner_item_id_fkey"
            columns: ["planner_item_id"]
            isOneToOne: false
            referencedRelation: "planner_items"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_concepts: {
        Row: {
          activity_prompt: string | null
          behavior_notes: string | null
          category: string | null
          cognitive_load: string | null
          cognitive_load_int: number | null
          color: string | null
          concept_key: string
          created_at: string
          created_by: string | null
          default_estimated_duration_minutes: number | null
          default_min_duration_seconds: number
          default_safe_space: boolean
          energy_impact: string | null
          family_id: string
          hyperfocus_risk: boolean
          id: string
          is_deleted: boolean
          label: string
          location: string | null
          location_id: string | null
          parent_concept_id: string | null
          priority: number
          requires_transition_support: boolean
          tags: string[]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          activity_prompt?: string | null
          behavior_notes?: string | null
          category?: string | null
          cognitive_load?: string | null
          cognitive_load_int?: number | null
          color?: string | null
          concept_key: string
          created_at?: string
          created_by?: string | null
          default_estimated_duration_minutes?: number | null
          default_min_duration_seconds?: number
          default_safe_space?: boolean
          energy_impact?: string | null
          family_id: string
          hyperfocus_risk?: boolean
          id?: string
          is_deleted?: boolean
          label: string
          location?: string | null
          location_id?: string | null
          parent_concept_id?: string | null
          priority?: number
          requires_transition_support?: boolean
          tags?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          activity_prompt?: string | null
          behavior_notes?: string | null
          category?: string | null
          cognitive_load?: string | null
          cognitive_load_int?: number | null
          color?: string | null
          concept_key?: string
          created_at?: string
          created_by?: string | null
          default_estimated_duration_minutes?: number | null
          default_min_duration_seconds?: number
          default_safe_space?: boolean
          energy_impact?: string | null
          family_id?: string
          hyperfocus_risk?: boolean
          id?: string
          is_deleted?: boolean
          label?: string
          location?: string | null
          location_id?: string | null
          parent_concept_id?: string | null
          priority?: number
          requires_transition_support?: boolean
          tags?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_concepts_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_concepts_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_concepts_parent_concept_id_fkey"
            columns: ["parent_concept_id"]
            isOneToOne: false
            referencedRelation: "activity_concepts"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_master_pin: {
        Row: {
          created_at: string
          email: string
          id: string
          pin_hash: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          pin_hash: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          pin_hash?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      admin_pin_attempts: {
        Row: {
          attempted_at: string
          id: string
          ip_hash: string
          succeeded: boolean
        }
        Insert: {
          attempted_at?: string
          id?: string
          ip_hash: string
          succeeded?: boolean
        }
        Update: {
          attempted_at?: string
          id?: string
          ip_hash?: string
          succeeded?: boolean
        }
        Relationships: []
      }
      agent_directives: {
        Row: {
          body: string
          config: Json
          created_at: string
          created_by: string | null
          directive_key: string
          family_id: string
          id: string
          is_active: boolean
          is_deleted: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          body: string
          config?: Json
          created_at?: string
          created_by?: string | null
          directive_key: string
          family_id: string
          id?: string
          is_active?: boolean
          is_deleted?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          config?: Json
          created_at?: string
          created_by?: string | null
          directive_key?: string
          family_id?: string
          id?: string
          is_active?: boolean
          is_deleted?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      agent_goal_alerts: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          channel: string
          closed_at: string | null
          consecutive_failures_at_open: number
          dispatched_to: Json
          error: string | null
          family_id: string
          goal_id: string
          id: string
          kind: string
          lovable_prompt: string | null
          metadata: Json
          opened_at: string
          severity: string
          twilio_sids: string[]
        }
        Insert: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          channel: string
          closed_at?: string | null
          consecutive_failures_at_open?: number
          dispatched_to?: Json
          error?: string | null
          family_id: string
          goal_id: string
          id?: string
          kind: string
          lovable_prompt?: string | null
          metadata?: Json
          opened_at?: string
          severity: string
          twilio_sids?: string[]
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          channel?: string
          closed_at?: string | null
          consecutive_failures_at_open?: number
          dispatched_to?: Json
          error?: string | null
          family_id?: string
          goal_id?: string
          id?: string
          kind?: string
          lovable_prompt?: string | null
          metadata?: Json
          opened_at?: string
          severity?: string
          twilio_sids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "agent_goal_alerts_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "agent_goals"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_goal_runs: {
        Row: {
          duration_ms: number | null
          error: string | null
          family_id: string
          finished_at: string | null
          goal_id: string
          http_status: number | null
          id: string
          outcome: string | null
          payload_summary: Json
          started_at: string
          status: string
          summary: string | null
          warnings: Json
        }
        Insert: {
          duration_ms?: number | null
          error?: string | null
          family_id: string
          finished_at?: string | null
          goal_id: string
          http_status?: number | null
          id?: string
          outcome?: string | null
          payload_summary?: Json
          started_at?: string
          status: string
          summary?: string | null
          warnings?: Json
        }
        Update: {
          duration_ms?: number | null
          error?: string | null
          family_id?: string
          finished_at?: string | null
          goal_id?: string
          http_status?: number | null
          id?: string
          outcome?: string | null
          payload_summary?: Json
          started_at?: string
          status?: string
          summary?: string | null
          warnings?: Json
        }
        Relationships: [
          {
            foreignKeyName: "agent_goal_runs_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "agent_goals"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_goals: {
        Row: {
          brain_region: string | null
          budget_resets_at: string
          category: string
          consecutive_failures: number
          created_at: string
          description: string | null
          enabled: boolean
          estimated_monthly_cost_eur: number
          expected_max_gap_seconds: number | null
          family_id: string
          id: string
          is_deleted: boolean
          is_llm: boolean
          last_duration_ms: number | null
          last_error: string | null
          last_run_at: string | null
          last_run_outcome: string
          last_run_summary: string | null
          last_status: string | null
          last_warnings: Json
          max_retries: number
          metadata: Json
          monthly_budget_cents: number
          next_run_at: string | null
          owner_route: string | null
          paused_by_budget_at: string | null
          schedule_cron: string | null
          severity_on_fail: string
          slug: string
          spent_cents_current_month: number
          title: string
          total_failures: number
          total_runs: number
          updated_at: string
          why_it_matters: string | null
          why_it_matters_en: string | null
        }
        Insert: {
          brain_region?: string | null
          budget_resets_at?: string
          category: string
          consecutive_failures?: number
          created_at?: string
          description?: string | null
          enabled?: boolean
          estimated_monthly_cost_eur?: number
          expected_max_gap_seconds?: number | null
          family_id: string
          id?: string
          is_deleted?: boolean
          is_llm?: boolean
          last_duration_ms?: number | null
          last_error?: string | null
          last_run_at?: string | null
          last_run_outcome?: string
          last_run_summary?: string | null
          last_status?: string | null
          last_warnings?: Json
          max_retries?: number
          metadata?: Json
          monthly_budget_cents?: number
          next_run_at?: string | null
          owner_route?: string | null
          paused_by_budget_at?: string | null
          schedule_cron?: string | null
          severity_on_fail?: string
          slug: string
          spent_cents_current_month?: number
          title: string
          total_failures?: number
          total_runs?: number
          updated_at?: string
          why_it_matters?: string | null
          why_it_matters_en?: string | null
        }
        Update: {
          brain_region?: string | null
          budget_resets_at?: string
          category?: string
          consecutive_failures?: number
          created_at?: string
          description?: string | null
          enabled?: boolean
          estimated_monthly_cost_eur?: number
          expected_max_gap_seconds?: number | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          is_llm?: boolean
          last_duration_ms?: number | null
          last_error?: string | null
          last_run_at?: string | null
          last_run_outcome?: string
          last_run_summary?: string | null
          last_status?: string | null
          last_warnings?: Json
          max_retries?: number
          metadata?: Json
          monthly_budget_cents?: number
          next_run_at?: string | null
          owner_route?: string | null
          paused_by_budget_at?: string | null
          schedule_cron?: string | null
          severity_on_fail?: string
          slug?: string
          spent_cents_current_month?: number
          title?: string
          total_failures?: number
          total_runs?: number
          updated_at?: string
          why_it_matters?: string | null
          why_it_matters_en?: string | null
        }
        Relationships: []
      }
      agent_notifications: {
        Row: {
          acknowledged_at: string | null
          body: string
          caregiver_profile_id: string | null
          channel: string
          created_at: string
          dedupe_key: string | null
          deeplink: string | null
          family_id: string
          id: string
          metadata: Json
          sent_at: string | null
          status: string
          thought_id: string | null
          title: string
          urgency: string
        }
        Insert: {
          acknowledged_at?: string | null
          body: string
          caregiver_profile_id?: string | null
          channel: string
          created_at?: string
          dedupe_key?: string | null
          deeplink?: string | null
          family_id: string
          id?: string
          metadata?: Json
          sent_at?: string | null
          status?: string
          thought_id?: string | null
          title: string
          urgency?: string
        }
        Update: {
          acknowledged_at?: string | null
          body?: string
          caregiver_profile_id?: string | null
          channel?: string
          created_at?: string
          dedupe_key?: string | null
          deeplink?: string | null
          family_id?: string
          id?: string
          metadata?: Json
          sent_at?: string | null
          status?: string
          thought_id?: string | null
          title?: string
          urgency?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_notifications_caregiver_profile_id_fkey"
            columns: ["caregiver_profile_id"]
            isOneToOne: false
            referencedRelation: "caregiver_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_notifications_thought_id_fkey"
            columns: ["thought_id"]
            isOneToOne: false
            referencedRelation: "agent_thoughts"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_rca_attempts: {
        Row: {
          alert_id: string
          attempted_action: Database["public"]["Enums"]["agent_rca_action"]
          attempted_at: string
          family_id: string
          goal_id: string
          hypothesis: string
          id: string
          model: string | null
          outcome: string
          raw_response: Json | null
        }
        Insert: {
          alert_id: string
          attempted_action?: Database["public"]["Enums"]["agent_rca_action"]
          attempted_at?: string
          family_id: string
          goal_id: string
          hypothesis?: string
          id?: string
          model?: string | null
          outcome?: string
          raw_response?: Json | null
        }
        Update: {
          alert_id?: string
          attempted_action?: Database["public"]["Enums"]["agent_rca_action"]
          attempted_at?: string
          family_id?: string
          goal_id?: string
          hypothesis?: string
          id?: string
          model?: string | null
          outcome?: string
          raw_response?: Json | null
        }
        Relationships: []
      }
      agent_runtime_config: {
        Row: {
          cron_secret: string
          id: string
          think_url: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          cron_secret: string
          id?: string
          think_url: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          cron_secret?: string
          id?: string
          think_url?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      agent_thoughts: {
        Row: {
          context_snapshot: Json
          created_at: string
          decisions: Json
          error: string | null
          event_type: string | null
          family_id: string
          id: string
          latency_ms: number | null
          model: string | null
          occurred_at: string
          prompt_hash: string | null
          skipped: Json
          status: string
          summary: string | null
          tool_calls: Json
          trigger: string
        }
        Insert: {
          context_snapshot?: Json
          created_at?: string
          decisions?: Json
          error?: string | null
          event_type?: string | null
          family_id: string
          id?: string
          latency_ms?: number | null
          model?: string | null
          occurred_at?: string
          prompt_hash?: string | null
          skipped?: Json
          status?: string
          summary?: string | null
          tool_calls?: Json
          trigger: string
        }
        Update: {
          context_snapshot?: Json
          created_at?: string
          decisions?: Json
          error?: string | null
          event_type?: string | null
          family_id?: string
          id?: string
          latency_ms?: number | null
          model?: string | null
          occurred_at?: string
          prompt_hash?: string | null
          skipped?: Json
          status?: string
          summary?: string | null
          tool_calls?: Json
          trigger?: string
        }
        Relationships: []
      }
      ai_core_identity: {
        Row: {
          change_note: string | null
          core_directive: string
          created_at: string
          created_by: string | null
          family_id: string
          id: string
          name: string
        }
        Insert: {
          change_note?: string | null
          core_directive: string
          created_at?: string
          created_by?: string | null
          family_id: string
          id?: string
          name?: string
        }
        Update: {
          change_note?: string | null
          core_directive?: string
          created_at?: string
          created_by?: string | null
          family_id?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      ai_proposals: {
        Row: {
          accepted_fields: string[]
          core_identity_id: string | null
          created_at: string
          created_by: string | null
          family_id: string
          id: string
          input_payload: Json
          is_deleted: boolean
          model: string | null
          proposed_patch: Json
          rationale: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source: string
          status: string
          target_id: string | null
          target_type: string
          task: string
        }
        Insert: {
          accepted_fields?: string[]
          core_identity_id?: string | null
          created_at?: string
          created_by?: string | null
          family_id: string
          id?: string
          input_payload?: Json
          is_deleted?: boolean
          model?: string | null
          proposed_patch?: Json
          rationale?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source: string
          status?: string
          target_id?: string | null
          target_type: string
          task: string
        }
        Update: {
          accepted_fields?: string[]
          core_identity_id?: string | null
          created_at?: string
          created_by?: string | null
          family_id?: string
          id?: string
          input_payload?: Json
          is_deleted?: boolean
          model?: string | null
          proposed_patch?: Json
          rationale?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          status?: string
          target_id?: string | null
          target_type?: string
          task?: string
        }
        Relationships: []
      }
      audit_events: {
        Row: {
          action: string
          actor_user_id: string | null
          after: Json | null
          before: Json | null
          entity_id: string | null
          entity_table: string
          family_id: string
          id: string
          metadata: Json
          occurred_at: string
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          after?: Json | null
          before?: Json | null
          entity_id?: string | null
          entity_table: string
          family_id: string
          id?: string
          metadata?: Json
          occurred_at?: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          after?: Json | null
          before?: Json | null
          entity_id?: string | null
          entity_table?: string
          family_id?: string
          id?: string
          metadata?: Json
          occurred_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_events_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_days: {
        Row: {
          created_at: string
          date: string
          fetched_at: string
          id: string
          is_deleted: boolean
          kind: string
          name: string | null
          payload: Json
          region_code: string
          source: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          date: string
          fetched_at?: string
          id?: string
          is_deleted?: boolean
          kind: string
          name?: string | null
          payload?: Json
          region_code: string
          source?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          date?: string
          fetched_at?: string
          id?: string
          is_deleted?: boolean
          kind?: string
          name?: string | null
          payload?: Json
          region_code?: string
          source?: string
          updated_at?: string
        }
        Relationships: []
      }
      caregiver_profiles: {
        Row: {
          comm_style: string | null
          created_at: string
          created_by: string | null
          display_name: string
          escalation_priority: number
          family_id: string
          goals: string | null
          id: string
          is_active: boolean
          is_deleted: boolean
          linked_phone_id: string | null
          metadata: Json
          preferred_channel: string
          preferred_language: string
          pronouns: string | null
          quiet_hours_end: string | null
          quiet_hours_start: string | null
          relationship_to_child: string | null
          reminder_prefs: Json
          responsibilities: string[]
          role: string
          timezone: string
          updated_at: string
          updated_by: string | null
          user_id: string | null
        }
        Insert: {
          comm_style?: string | null
          created_at?: string
          created_by?: string | null
          display_name: string
          escalation_priority?: number
          family_id: string
          goals?: string | null
          id?: string
          is_active?: boolean
          is_deleted?: boolean
          linked_phone_id?: string | null
          metadata?: Json
          preferred_channel?: string
          preferred_language?: string
          pronouns?: string | null
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          relationship_to_child?: string | null
          reminder_prefs?: Json
          responsibilities?: string[]
          role?: string
          timezone?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
        }
        Update: {
          comm_style?: string | null
          created_at?: string
          created_by?: string | null
          display_name?: string
          escalation_priority?: number
          family_id?: string
          goals?: string | null
          id?: string
          is_active?: boolean
          is_deleted?: boolean
          linked_phone_id?: string | null
          metadata?: Json
          preferred_channel?: string
          preferred_language?: string
          pronouns?: string | null
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          relationship_to_child?: string | null
          reminder_prefs?: Json
          responsibilities?: string[]
          role?: string
          timezone?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "caregiver_profiles_linked_phone_id_fkey"
            columns: ["linked_phone_id"]
            isOneToOne: false
            referencedRelation: "parent_phone_links"
            referencedColumns: ["id"]
          },
        ]
      }
      child_profiles: {
        Row: {
          biological_sex: string | null
          calming_strategies: string | null
          communication_style: string | null
          created_at: string
          created_by: string | null
          date_of_birth: string | null
          diagnosis: string | null
          display_name: string
          family_id: string
          freeform_notes: string | null
          id: string
          interests: string | null
          is_active: boolean
          is_deleted: boolean
          metadata: Json
          pronouns: string | null
          rules_of_engagement: string | null
          sensory_profile: string | null
          triggers: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          biological_sex?: string | null
          calming_strategies?: string | null
          communication_style?: string | null
          created_at?: string
          created_by?: string | null
          date_of_birth?: string | null
          diagnosis?: string | null
          display_name?: string
          family_id: string
          freeform_notes?: string | null
          id?: string
          interests?: string | null
          is_active?: boolean
          is_deleted?: boolean
          metadata?: Json
          pronouns?: string | null
          rules_of_engagement?: string | null
          sensory_profile?: string | null
          triggers?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          biological_sex?: string | null
          calming_strategies?: string | null
          communication_style?: string | null
          created_at?: string
          created_by?: string | null
          date_of_birth?: string | null
          diagnosis?: string | null
          display_name?: string
          family_id?: string
          freeform_notes?: string | null
          id?: string
          interests?: string | null
          is_active?: boolean
          is_deleted?: boolean
          metadata?: Json
          pronouns?: string | null
          rules_of_engagement?: string | null
          sensory_profile?: string | null
          triggers?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      daily_logbook_entries: {
        Row: {
          created_at: string
          created_by: string | null
          entry_date: string
          family_id: string
          id: string
          is_deleted: boolean
          metadata: Json
          mood_rating: number | null
          notes: string | null
          sleep_rating: number | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          entry_date: string
          family_id: string
          id?: string
          is_deleted?: boolean
          metadata?: Json
          mood_rating?: number | null
          notes?: string | null
          sleep_rating?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          entry_date?: string
          family_id?: string
          id?: string
          is_deleted?: boolean
          metadata?: Json
          mood_rating?: number | null
          notes?: string | null
          sleep_rating?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_logbook_entries_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_metric_entries: {
        Row: {
          created_at: string
          created_by: string
          entry_date: string
          family_id: string
          id: string
          is_archived: boolean
          is_deleted: boolean
          metadata: Json
          metric_kind: string
          updated_at: string
          updated_by: string | null
          value_numeric: number | null
          value_text: string | null
        }
        Insert: {
          created_at?: string
          created_by: string
          entry_date: string
          family_id: string
          id?: string
          is_archived?: boolean
          is_deleted?: boolean
          metadata?: Json
          metric_kind: string
          updated_at?: string
          updated_by?: string | null
          value_numeric?: number | null
          value_text?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          entry_date?: string
          family_id?: string
          id?: string
          is_archived?: boolean
          is_deleted?: boolean
          metadata?: Json
          metric_kind?: string
          updated_at?: string
          updated_by?: string | null
          value_numeric?: number | null
          value_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_metric_entries_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_reminder_state: {
        Row: {
          channel: string
          family_id: string
          level: number
          metadata: Json
          recipient_user_id: string | null
          sent_at: string
          target_date: string
        }
        Insert: {
          channel: string
          family_id: string
          level: number
          metadata?: Json
          recipient_user_id?: string | null
          sent_at?: string
          target_date: string
        }
        Update: {
          channel?: string
          family_id?: string
          level?: number
          metadata?: Json
          recipient_user_id?: string | null
          sent_at?: string
          target_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_reminder_state_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_retros: {
        Row: {
          created_at: string
          family_id: string
          generated_at: string
          id: string
          is_deleted: boolean
          model: string | null
          raw_inputs: Json
          retro_date: string
          summary: string | null
          updated_at: string
          what_helped: Json
          what_to_try_tomorrow: Json
        }
        Insert: {
          created_at?: string
          family_id: string
          generated_at?: string
          id?: string
          is_deleted?: boolean
          model?: string | null
          raw_inputs?: Json
          retro_date: string
          summary?: string | null
          updated_at?: string
          what_helped?: Json
          what_to_try_tomorrow?: Json
        }
        Update: {
          created_at?: string
          family_id?: string
          generated_at?: string
          id?: string
          is_deleted?: boolean
          model?: string | null
          raw_inputs?: Json
          retro_date?: string
          summary?: string | null
          updated_at?: string
          what_helped?: Json
          what_to_try_tomorrow?: Json
        }
        Relationships: [
          {
            foreignKeyName: "daily_retros_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      day_badges: {
        Row: {
          color: string | null
          created_at: string
          created_by: string | null
          day_date: string
          family_id: string
          icon: string | null
          id: string
          is_deleted: boolean
          kind: string
          label: string | null
          related_id: string | null
          related_table: string | null
        }
        Insert: {
          color?: string | null
          created_at?: string
          created_by?: string | null
          day_date: string
          family_id: string
          icon?: string | null
          id?: string
          is_deleted?: boolean
          kind: string
          label?: string | null
          related_id?: string | null
          related_table?: string | null
        }
        Update: {
          color?: string | null
          created_at?: string
          created_by?: string | null
          day_date?: string
          family_id?: string
          icon?: string | null
          id?: string
          is_deleted?: boolean
          kind?: string
          label?: string | null
          related_id?: string | null
          related_table?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "day_badges_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      day_index: {
        Row: {
          day_date: string
          document_count: number
          dominant_tags: string[]
          event_count: number
          family_id: string
          has_clinic: boolean
          has_document: boolean
          has_holiday: boolean
          has_meltdown: boolean
          health_count: number
          id: string
          logbook_count: number
          metadata: Json
          mood_avg: number | null
          nutrition_count: number
          planner_count: number
          sleep_avg: number | null
          summary: string | null
          updated_at: string
        }
        Insert: {
          day_date: string
          document_count?: number
          dominant_tags?: string[]
          event_count?: number
          family_id: string
          has_clinic?: boolean
          has_document?: boolean
          has_holiday?: boolean
          has_meltdown?: boolean
          health_count?: number
          id?: string
          logbook_count?: number
          metadata?: Json
          mood_avg?: number | null
          nutrition_count?: number
          planner_count?: number
          sleep_avg?: number | null
          summary?: string | null
          updated_at?: string
        }
        Update: {
          day_date?: string
          document_count?: number
          dominant_tags?: string[]
          event_count?: number
          family_id?: string
          has_clinic?: boolean
          has_document?: boolean
          has_holiday?: boolean
          has_meltdown?: boolean
          health_count?: number
          id?: string
          logbook_count?: number
          metadata?: Json
          mood_avg?: number | null
          nutrition_count?: number
          planner_count?: number
          sleep_avg?: number | null
          summary?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "day_index_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      day_metric_definitions: {
        Row: {
          colorway: string
          created_at: string
          family_id: string
          id: string
          is_default: boolean
          is_deleted: boolean
          label: string
          metric_key: string
          scale_max: number
          scale_min: number
          sort_order: number
          updated_at: string
        }
        Insert: {
          colorway?: string
          created_at?: string
          family_id: string
          id?: string
          is_default?: boolean
          is_deleted?: boolean
          label: string
          metric_key: string
          scale_max?: number
          scale_min?: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          colorway?: string
          created_at?: string
          family_id?: string
          id?: string
          is_default?: boolean
          is_deleted?: boolean
          label?: string
          metric_key?: string
          scale_max?: number
          scale_min?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "day_metric_definitions_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      day_template_blocks: {
        Row: {
          activity_concept_id: string | null
          block_kind: string
          created_at: string
          end_time: string | null
          family_id: string
          id: string
          is_deleted: boolean
          notes: string | null
          position: number
          start_time: string
          template_id: string
          title: string
          updated_at: string
        }
        Insert: {
          activity_concept_id?: string | null
          block_kind?: string
          created_at?: string
          end_time?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          notes?: string | null
          position?: number
          start_time: string
          template_id: string
          title: string
          updated_at?: string
        }
        Update: {
          activity_concept_id?: string | null
          block_kind?: string
          created_at?: string
          end_time?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          notes?: string | null
          position?: number
          start_time?: string
          template_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "day_template_blocks_activity_concept_id_fkey"
            columns: ["activity_concept_id"]
            isOneToOne: false
            referencedRelation: "activity_concepts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "day_template_blocks_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "day_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      day_templates: {
        Row: {
          applies_on_vacation: boolean
          created_at: string
          created_by: string | null
          day_type: string
          default_weekdays: string
          description: string | null
          family_id: string
          id: string
          is_active: boolean
          is_deleted: boolean
          metadata: Json
          name: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          applies_on_vacation?: boolean
          created_at?: string
          created_by?: string | null
          day_type?: string
          default_weekdays?: string
          description?: string | null
          family_id: string
          id?: string
          is_active?: boolean
          is_deleted?: boolean
          metadata?: Json
          name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          applies_on_vacation?: boolean
          created_at?: string
          created_by?: string | null
          day_type?: string
          default_weekdays?: string
          description?: string | null
          family_id?: string
          id?: string
          is_active?: boolean
          is_deleted?: boolean
          metadata?: Json
          name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      dev_test_credentials: {
        Row: {
          created_at: string
          email: string
          family_id: string
          password: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          email: string
          family_id: string
          password: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          family_id?: string
          password?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dev_test_credentials_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      device_location_pings: {
        Row: {
          accuracy_m: number | null
          altitude_m: number | null
          battery_pct: number | null
          created_at: string
          created_by: string | null
          device_id: string | null
          family_id: string
          heading_deg: number | null
          id: string
          latitude: number
          longitude: number
          metadata: Json
          observed_at: string
          source: string
          speed_mps: number | null
        }
        Insert: {
          accuracy_m?: number | null
          altitude_m?: number | null
          battery_pct?: number | null
          created_at?: string
          created_by?: string | null
          device_id?: string | null
          family_id: string
          heading_deg?: number | null
          id?: string
          latitude: number
          longitude: number
          metadata?: Json
          observed_at?: string
          source?: string
          speed_mps?: number | null
        }
        Update: {
          accuracy_m?: number | null
          altitude_m?: number | null
          battery_pct?: number | null
          created_at?: string
          created_by?: string | null
          device_id?: string | null
          family_id?: string
          heading_deg?: number | null
          id?: string
          latitude?: number
          longitude?: number
          metadata?: Json
          observed_at?: string
          source?: string
          speed_mps?: number | null
        }
        Relationships: []
      }
      device_sessions: {
        Row: {
          created_at: string
          device_id: string
          expires_at: string | null
          family_id: string
          id: string
          is_deleted: boolean
          last_seen_at: string | null
          session_token_hash: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          device_id: string
          expires_at?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          last_seen_at?: string | null
          session_token_hash: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          device_id?: string
          expires_at?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          last_seen_at?: string | null
          session_token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_sessions_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "elija_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_sessions_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      documents_registry: {
        Row: {
          created_at: string
          created_by: string | null
          document_date: string | null
          document_type: string | null
          family_id: string
          file_size_bytes: number | null
          id: string
          is_deleted: boolean
          metadata: Json
          mime_type: string
          storage_bucket: string
          storage_path: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          document_date?: string | null
          document_type?: string | null
          family_id: string
          file_size_bytes?: number | null
          id?: string
          is_deleted?: boolean
          metadata?: Json
          mime_type?: string
          storage_bucket?: string
          storage_path: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          document_date?: string | null
          document_type?: string | null
          family_id?: string
          file_size_bytes?: number | null
          id?: string
          is_deleted?: boolean
          metadata?: Json
          mime_type?: string
          storage_bucket?: string
          storage_path?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_registry_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      drive_ingest_log: {
        Row: {
          created_at: string
          document_id: string | null
          drive_file_id: string
          drive_file_name: string | null
          error: string | null
          family_id: string
          id: string
          metadata: Json
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          document_id?: string | null
          drive_file_id: string
          drive_file_name?: string | null
          error?: string | null
          family_id: string
          id?: string
          metadata?: Json
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          document_id?: string | null
          drive_file_id?: string
          drive_file_name?: string | null
          error?: string | null
          family_id?: string
          id?: string
          metadata?: Json
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      elija_devices: {
        Row: {
          created_at: string
          created_by: string | null
          device_name: string
          device_type: string
          family_id: string
          id: string
          is_active: boolean
          is_deleted: boolean
          last_location: Json | null
          last_seen_at: string | null
          last_snapshot_at: string | null
          last_snapshot_slot: string | null
          last_snapshot_version: number | null
          pin_hash: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          device_name: string
          device_type?: string
          family_id: string
          id?: string
          is_active?: boolean
          is_deleted?: boolean
          last_location?: Json | null
          last_seen_at?: string | null
          last_snapshot_at?: string | null
          last_snapshot_slot?: string | null
          last_snapshot_version?: number | null
          pin_hash: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          device_name?: string
          device_type?: string
          family_id?: string
          id?: string
          is_active?: boolean
          is_deleted?: boolean
          last_location?: Json | null
          last_seen_at?: string | null
          last_snapshot_at?: string | null
          last_snapshot_slot?: string | null
          last_snapshot_version?: number | null
          pin_hash?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "elija_devices_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      event_logs: {
        Row: {
          activity_concept_id: string | null
          created_at: string
          created_by: string | null
          device_id: string | null
          event_type: string
          family_id: string
          id: string
          is_deleted: boolean
          location: Json | null
          metadata: Json
          occurred_at: string
          planner_item_id: string | null
        }
        Insert: {
          activity_concept_id?: string | null
          created_at?: string
          created_by?: string | null
          device_id?: string | null
          event_type: string
          family_id: string
          id?: string
          is_deleted?: boolean
          location?: Json | null
          metadata?: Json
          occurred_at?: string
          planner_item_id?: string | null
        }
        Update: {
          activity_concept_id?: string | null
          created_at?: string
          created_by?: string | null
          device_id?: string | null
          event_type?: string
          family_id?: string
          id?: string
          is_deleted?: boolean
          location?: Json | null
          metadata?: Json
          occurred_at?: string
          planner_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_logs_activity_concept_id_fkey"
            columns: ["activity_concept_id"]
            isOneToOne: false
            referencedRelation: "activity_concepts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_logs_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "elija_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_logs_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_logs_planner_item_id_fkey"
            columns: ["planner_item_id"]
            isOneToOne: false
            referencedRelation: "planner_items"
            referencedColumns: ["id"]
          },
        ]
      }
      families: {
        Row: {
          active_symbol_set_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_deleted: boolean
          name: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          active_symbol_set_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_deleted?: boolean
          name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active_symbol_set_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_deleted?: boolean
          name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "families_active_symbol_set_id_fkey"
            columns: ["active_symbol_set_id"]
            isOneToOne: false
            referencedRelation: "symbol_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      family_events: {
        Row: {
          created_at: string
          created_by: string | null
          event_type: string
          family_id: string
          id: string
          occurred_at: string
          payload: Json
          related_id: string | null
          severity: string
          source: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          event_type: string
          family_id: string
          id?: string
          occurred_at?: string
          payload?: Json
          related_id?: string | null
          severity?: string
          source?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          event_type?: string
          family_id?: string
          id?: string
          occurred_at?: string
          payload?: Json
          related_id?: string | null
          severity?: string
          source?: string
        }
        Relationships: []
      }
      family_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          created_by: string | null
          email: string
          family_id: string
          id: string
          invited_by: string | null
          is_deleted: boolean
          metadata: Json
          revoked_at: string | null
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          created_by?: string | null
          email: string
          family_id: string
          id?: string
          invited_by?: string | null
          is_deleted?: boolean
          metadata?: Json
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          created_by?: string | null
          email?: string
          family_id?: string
          id?: string
          invited_by?: string | null
          is_deleted?: boolean
          metadata?: Json
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      family_settings: {
        Row: {
          ai_autofill_enabled: boolean
          ai_paused_until: string | null
          apple_health_token: string | null
          apple_health_token_set_at: string | null
          auto_holiday_day_type: string
          backfill_threshold_months: number
          bear_unread_at: string | null
          brain_rules: Json
          brand_logo_url: string | null
          calendar_mode: string
          created_at: string
          created_by: string | null
          daily_reminders_enabled: boolean
          drive_inbox_folder_id: string | null
          drive_processed_folder_id: string | null
          family_id: string
          heartbeat_interval_minutes: number
          heartbeat_ran_at: string | null
          id: string
          is_deleted: boolean
          is_heartbeat_paused: boolean
          kid_view_routine_display: string
          metadata: Json
          night_mode_enabled: boolean
          night_mode_type: string
          nightly_hr_watchdog_enabled: boolean
          proactive_prep_enabled: boolean
          proactive_prep_lead_days: number
          region_code: string
          reminder_sms_days_before: number
          reminder_web_days_before: number
          system_output_language: string
          timezone: string
          updated_at: string
          updated_by: string | null
          wake_up_time: string
          wallet_fish_low_water_mark: number
        }
        Insert: {
          ai_autofill_enabled?: boolean
          ai_paused_until?: string | null
          apple_health_token?: string | null
          apple_health_token_set_at?: string | null
          auto_holiday_day_type?: string
          backfill_threshold_months?: number
          bear_unread_at?: string | null
          brain_rules?: Json
          brand_logo_url?: string | null
          calendar_mode?: string
          created_at?: string
          created_by?: string | null
          daily_reminders_enabled?: boolean
          drive_inbox_folder_id?: string | null
          drive_processed_folder_id?: string | null
          family_id: string
          heartbeat_interval_minutes?: number
          heartbeat_ran_at?: string | null
          id?: string
          is_deleted?: boolean
          is_heartbeat_paused?: boolean
          kid_view_routine_display?: string
          metadata?: Json
          night_mode_enabled?: boolean
          night_mode_type?: string
          nightly_hr_watchdog_enabled?: boolean
          proactive_prep_enabled?: boolean
          proactive_prep_lead_days?: number
          region_code?: string
          reminder_sms_days_before?: number
          reminder_web_days_before?: number
          system_output_language?: string
          timezone?: string
          updated_at?: string
          updated_by?: string | null
          wake_up_time?: string
          wallet_fish_low_water_mark?: number
        }
        Update: {
          ai_autofill_enabled?: boolean
          ai_paused_until?: string | null
          apple_health_token?: string | null
          apple_health_token_set_at?: string | null
          auto_holiday_day_type?: string
          backfill_threshold_months?: number
          bear_unread_at?: string | null
          brain_rules?: Json
          brand_logo_url?: string | null
          calendar_mode?: string
          created_at?: string
          created_by?: string | null
          daily_reminders_enabled?: boolean
          drive_inbox_folder_id?: string | null
          drive_processed_folder_id?: string | null
          family_id?: string
          heartbeat_interval_minutes?: number
          heartbeat_ran_at?: string | null
          id?: string
          is_deleted?: boolean
          is_heartbeat_paused?: boolean
          kid_view_routine_display?: string
          metadata?: Json
          night_mode_enabled?: boolean
          night_mode_type?: string
          nightly_hr_watchdog_enabled?: boolean
          proactive_prep_enabled?: boolean
          proactive_prep_lead_days?: number
          region_code?: string
          reminder_sms_days_before?: number
          reminder_web_days_before?: number
          system_output_language?: string
          timezone?: string
          updated_at?: string
          updated_by?: string | null
          wake_up_time?: string
          wallet_fish_low_water_mark?: number
        }
        Relationships: []
      }
      family_tag_settings: {
        Row: {
          created_at: string
          created_by: string | null
          family_id: string
          id: string
          is_deleted: boolean
          lucide_icon: string | null
          tag_name: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          lucide_icon?: string | null
          tag_name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          lucide_icon?: string | null
          tag_name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      future_timeline_items: {
        Row: {
          ai_draft: string | null
          ai_draft_generated_at: string | null
          ai_draft_model: string | null
          channel: string
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string | null
          due_date: string | null
          due_time: string | null
          family_id: string
          id: string
          is_deleted: boolean
          kind: string
          last_fired_at: string | null
          metadata: Json
          notes: string | null
          priority: string
          recipient_user_ids: string[]
          related_id: string | null
          related_table: string | null
          reminder_sms_sent_at: string | null
          reminder_web_sent_at: string | null
          repeat_until_done: boolean
          resolution_storage_path: string | null
          resolution_uploaded_at: string | null
          snooze_count: number
          source: string
          source_document_id: string | null
          status: string
          tags: string[]
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          ai_draft?: string | null
          ai_draft_generated_at?: string | null
          ai_draft_model?: string | null
          channel?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          due_time?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          kind?: string
          last_fired_at?: string | null
          metadata?: Json
          notes?: string | null
          priority?: string
          recipient_user_ids?: string[]
          related_id?: string | null
          related_table?: string | null
          reminder_sms_sent_at?: string | null
          reminder_web_sent_at?: string | null
          repeat_until_done?: boolean
          resolution_storage_path?: string | null
          resolution_uploaded_at?: string | null
          snooze_count?: number
          source?: string
          source_document_id?: string | null
          status?: string
          tags?: string[]
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ai_draft?: string | null
          ai_draft_generated_at?: string | null
          ai_draft_model?: string | null
          channel?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          due_time?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          kind?: string
          last_fired_at?: string | null
          metadata?: Json
          notes?: string | null
          priority?: string
          recipient_user_ids?: string[]
          related_id?: string | null
          related_table?: string | null
          reminder_sms_sent_at?: string | null
          reminder_web_sent_at?: string | null
          repeat_until_done?: boolean
          resolution_storage_path?: string | null
          resolution_uploaded_at?: string | null
          snooze_count?: number
          source?: string
          source_document_id?: string | null
          status?: string
          tags?: string[]
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "future_timeline_items_source_document_id_fkey"
            columns: ["source_document_id"]
            isOneToOne: false
            referencedRelation: "documents_registry"
            referencedColumns: ["id"]
          },
        ]
      }
      health_metric_types: {
        Row: {
          category: string | null
          created_at: string
          family_id: string | null
          id: string
          is_deleted: boolean
          key: string
          label: string
          metadata: Json
          unit: string | null
          updated_at: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          family_id?: string | null
          id?: string
          is_deleted?: boolean
          key: string
          label: string
          metadata?: Json
          unit?: string | null
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          family_id?: string | null
          id?: string
          is_deleted?: boolean
          key?: string
          label?: string
          metadata?: Json
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_metric_types_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      health_observations: {
        Row: {
          created_at: string
          created_by: string | null
          external_id: string | null
          family_id: string
          id: string
          is_archived: boolean
          is_deleted: boolean
          metadata: Json
          metric_type_id: string
          observed_at: string
          origin_label: string | null
          planned_day_item_id: string | null
          planner_item_id: string | null
          source: string | null
          source_document_id: string | null
          unit: string | null
          updated_at: string
          updated_by: string | null
          value_numeric: number | null
          value_text: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          external_id?: string | null
          family_id: string
          id?: string
          is_archived?: boolean
          is_deleted?: boolean
          metadata?: Json
          metric_type_id: string
          observed_at: string
          origin_label?: string | null
          planned_day_item_id?: string | null
          planner_item_id?: string | null
          source?: string | null
          source_document_id?: string | null
          unit?: string | null
          updated_at?: string
          updated_by?: string | null
          value_numeric?: number | null
          value_text?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          external_id?: string | null
          family_id?: string
          id?: string
          is_archived?: boolean
          is_deleted?: boolean
          metadata?: Json
          metric_type_id?: string
          observed_at?: string
          origin_label?: string | null
          planned_day_item_id?: string | null
          planner_item_id?: string | null
          source?: string | null
          source_document_id?: string | null
          unit?: string | null
          updated_at?: string
          updated_by?: string | null
          value_numeric?: number | null
          value_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "health_observations_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_observations_metric_type_id_fkey"
            columns: ["metric_type_id"]
            isOneToOne: false
            referencedRelation: "health_metric_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_observations_planned_day_item_id_fkey"
            columns: ["planned_day_item_id"]
            isOneToOne: false
            referencedRelation: "planned_day_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_observations_planner_item_id_fkey"
            columns: ["planner_item_id"]
            isOneToOne: false
            referencedRelation: "planner_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_observations_source_document_id_fkey"
            columns: ["source_document_id"]
            isOneToOne: false
            referencedRelation: "documents_registry"
            referencedColumns: ["id"]
          },
        ]
      }
      health_observations_daily: {
        Row: {
          avg_value: number | null
          created_at: string
          day: string
          family_id: string
          max_value: number | null
          metric_type_id: string
          min_value: number | null
          p95_value: number | null
          sample_count: number
          spike_count: number
        }
        Insert: {
          avg_value?: number | null
          created_at?: string
          day: string
          family_id: string
          max_value?: number | null
          metric_type_id: string
          min_value?: number | null
          p95_value?: number | null
          sample_count?: number
          spike_count?: number
        }
        Update: {
          avg_value?: number | null
          created_at?: string
          day?: string
          family_id?: string
          max_value?: number | null
          metric_type_id?: string
          min_value?: number | null
          p95_value?: number | null
          sample_count?: number
          spike_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "health_observations_daily_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_observations_daily_metric_type_id_fkey"
            columns: ["metric_type_id"]
            isOneToOne: false
            referencedRelation: "health_metric_types"
            referencedColumns: ["id"]
          },
        ]
      }
      health_observations_minute: {
        Row: {
          avg_value: number | null
          bucket_minute: string
          created_at: string
          family_id: string
          max_value: number | null
          metric_type_id: string
          min_value: number | null
          sample_count: number
        }
        Insert: {
          avg_value?: number | null
          bucket_minute: string
          created_at?: string
          family_id: string
          max_value?: number | null
          metric_type_id: string
          min_value?: number | null
          sample_count?: number
        }
        Update: {
          avg_value?: number | null
          bucket_minute?: string
          created_at?: string
          family_id?: string
          max_value?: number | null
          metric_type_id?: string
          min_value?: number | null
          sample_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "health_observations_minute_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_observations_minute_metric_type_id_fkey"
            columns: ["metric_type_id"]
            isOneToOne: false
            referencedRelation: "health_metric_types"
            referencedColumns: ["id"]
          },
        ]
      }
      kid_ui_nudges: {
        Row: {
          acknowledged_at: string | null
          created_at: string
          created_by: string | null
          dispatched_at: string | null
          family_id: string
          id: string
          is_deleted: boolean
          nudge_type: string
          payload: Json
          scheduled_for: string
          updated_at: string
        }
        Insert: {
          acknowledged_at?: string | null
          created_at?: string
          created_by?: string | null
          dispatched_at?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          nudge_type?: string
          payload?: Json
          scheduled_for: string
          updated_at?: string
        }
        Update: {
          acknowledged_at?: string | null
          created_at?: string
          created_by?: string | null
          dispatched_at?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          nudge_type?: string
          payload?: Json
          scheduled_for?: string
          updated_at?: string
        }
        Relationships: []
      }
      life_events: {
        Row: {
          child_id: string | null
          created_at: string
          created_by: string | null
          family_id: string
          id: string
          is_deleted: boolean
          occurred_on: string
          title: string
          updated_at: string
        }
        Insert: {
          child_id?: string | null
          created_at?: string
          created_by?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          occurred_on: string
          title: string
          updated_at?: string
        }
        Update: {
          child_id?: string | null
          created_at?: string
          created_by?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          occurred_on?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "life_events_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "child_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "life_events_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          created_at: string
          created_by: string | null
          family_id: string
          id: string
          is_deleted: boolean
          label: string
          short_code: number
          sort_order: number
          updated_at: string
          updated_by: string | null
          zone: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          label: string
          short_code: number
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
          zone: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          label?: string
          short_code?: number
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
          zone?: string
        }
        Relationships: []
      }
      memory_chunks: {
        Row: {
          content: string
          content_hash: string
          created_at: string
          embedding: string | null
          embedding_model: string
          family_id: string
          id: string
          is_deleted: boolean
          metadata: Json
          source_date: string | null
          source_id: string | null
          source_type: string
          updated_at: string
        }
        Insert: {
          content: string
          content_hash: string
          created_at?: string
          embedding?: string | null
          embedding_model?: string
          family_id: string
          id?: string
          is_deleted?: boolean
          metadata?: Json
          source_date?: string | null
          source_id?: string | null
          source_type: string
          updated_at?: string
        }
        Update: {
          content?: string
          content_hash?: string
          created_at?: string
          embedding?: string | null
          embedding_model?: string
          family_id?: string
          id?: string
          is_deleted?: boolean
          metadata?: Json
          source_date?: string | null
          source_id?: string | null
          source_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      memory_sync_state: {
        Row: {
          created_at: string
          family_id: string
          id: string
          last_run_at: string | null
          last_synced_at: string
          last_synced_id: string | null
          rows_embedded_total: number
          rows_skipped_total: number
          source_type: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          family_id: string
          id?: string
          last_run_at?: string | null
          last_synced_at?: string
          last_synced_id?: string | null
          rows_embedded_total?: number
          rows_skipped_total?: number
          source_type: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          family_id?: string
          id?: string
          last_run_at?: string | null
          last_synced_at?: string
          last_synced_id?: string | null
          rows_embedded_total?: number
          rows_skipped_total?: number
          source_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "memory_sync_state_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      migration_audit: {
        Row: {
          baseline_label: string
          captured_at: string
          digest: string
          id: string
          metadata: Json
          row_count: number
          table_name: string
        }
        Insert: {
          baseline_label: string
          captured_at?: string
          digest: string
          id?: string
          metadata?: Json
          row_count: number
          table_name: string
        }
        Update: {
          baseline_label?: string
          captured_at?: string
          digest?: string
          id?: string
          metadata?: Json
          row_count?: number
          table_name?: string
        }
        Relationships: []
      }
      nutrition_log_entries: {
        Row: {
          amount: number | null
          created_at: string
          created_by: string
          family_id: string
          id: string
          is_archived: boolean
          is_deleted: boolean
          log_date: string
          notes: string | null
          tag_key: string
          unit: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          amount?: number | null
          created_at?: string
          created_by: string
          family_id: string
          id?: string
          is_archived?: boolean
          is_deleted?: boolean
          log_date: string
          notes?: string | null
          tag_key: string
          unit?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount?: number | null
          created_at?: string
          created_by?: string
          family_id?: string
          id?: string
          is_archived?: boolean
          is_deleted?: boolean
          log_date?: string
          notes?: string | null
          tag_key?: string
          unit?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_log_entries_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      nutrition_logs: {
        Row: {
          created_at: string
          created_by: string | null
          family_id: string
          id: string
          is_deleted: boolean
          log_date: string
          metadata: Json
          tag_keys: string[]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          log_date: string
          metadata?: Json
          tag_keys?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          log_date?: string
          metadata?: Json
          tag_keys?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_logs_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      nutrition_tags: {
        Row: {
          category: string | null
          created_at: string
          created_by: string | null
          default_unit: string | null
          family_id: string
          id: string
          is_active: boolean
          is_custom: boolean
          is_deleted: boolean
          label: string
          tag_key: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          default_unit?: string | null
          family_id: string
          id?: string
          is_active?: boolean
          is_custom?: boolean
          is_deleted?: boolean
          label: string
          tag_key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          default_unit?: string | null
          family_id?: string
          id?: string
          is_active?: boolean
          is_custom?: boolean
          is_deleted?: boolean
          label?: string
          tag_key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_tags_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      outbound_messages: {
        Row: {
          body: string
          channel: string
          family_id: string
          id: string
          phone_e164: string | null
          related_reminder_id: string | null
          sent_at: string
          twilio_sid: string | null
          user_id: string | null
        }
        Insert: {
          body: string
          channel: string
          family_id: string
          id?: string
          phone_e164?: string | null
          related_reminder_id?: string | null
          sent_at?: string
          twilio_sid?: string | null
          user_id?: string | null
        }
        Update: {
          body?: string
          channel?: string
          family_id?: string
          id?: string
          phone_e164?: string | null
          related_reminder_id?: string | null
          sent_at?: string
          twilio_sid?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "outbound_messages_related_reminder_id_fkey"
            columns: ["related_reminder_id"]
            isOneToOne: false
            referencedRelation: "future_timeline_items"
            referencedColumns: ["id"]
          },
        ]
      }
      parent_phone_links: {
        Row: {
          created_at: string
          created_by: string | null
          display_name: string | null
          family_id: string
          id: string
          is_deleted: boolean
          phone_e164: string
          twilio_number: string | null
          updated_at: string
          updated_by: string | null
          user_id: string
          verification_attempts: number
          verification_code_expires_at: string | null
          verification_code_hash: string | null
          verification_last_sent_at: string | null
          verified_at: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          display_name?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          phone_e164: string
          twilio_number?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id: string
          verification_attempts?: number
          verification_code_expires_at?: string | null
          verification_code_hash?: string | null
          verification_last_sent_at?: string | null
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          display_name?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          phone_e164?: string
          twilio_number?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string
          verification_attempts?: number
          verification_code_expires_at?: string | null
          verification_code_hash?: string | null
          verification_last_sent_at?: string | null
          verified_at?: string | null
        }
        Relationships: []
      }
      planned_day_items: {
        Row: {
          activity_concept_id: string | null
          ai_rationale: string | null
          cognitive_load: number | null
          completed_at: string | null
          completed_by: string | null
          concept_key: string | null
          created_at: string
          day_segment: string
          deletion_reason: string | null
          end_time: string | null
          estimated_duration_minutes: number | null
          family_id: string
          id: string
          is_deleted: boolean
          is_locked: boolean
          is_routine: boolean
          label: string
          location_id: string | null
          metadata: Json
          min_duration_seconds: number
          parent_item_id: string | null
          planned_day_id: string | null
          position: number
          routine_color: string | null
          source: string
          start_time: string | null
          start_time_is_fixed: boolean
          symbol: string | null
          template_id: string | null
          updated_at: string
        }
        Insert: {
          activity_concept_id?: string | null
          ai_rationale?: string | null
          cognitive_load?: number | null
          completed_at?: string | null
          completed_by?: string | null
          concept_key?: string | null
          created_at?: string
          day_segment?: string
          deletion_reason?: string | null
          end_time?: string | null
          estimated_duration_minutes?: number | null
          family_id: string
          id?: string
          is_deleted?: boolean
          is_locked?: boolean
          is_routine?: boolean
          label: string
          location_id?: string | null
          metadata?: Json
          min_duration_seconds?: number
          parent_item_id?: string | null
          planned_day_id?: string | null
          position?: number
          routine_color?: string | null
          source?: string
          start_time?: string | null
          start_time_is_fixed?: boolean
          symbol?: string | null
          template_id?: string | null
          updated_at?: string
        }
        Update: {
          activity_concept_id?: string | null
          ai_rationale?: string | null
          cognitive_load?: number | null
          completed_at?: string | null
          completed_by?: string | null
          concept_key?: string | null
          created_at?: string
          day_segment?: string
          deletion_reason?: string | null
          end_time?: string | null
          estimated_duration_minutes?: number | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          is_locked?: boolean
          is_routine?: boolean
          label?: string
          location_id?: string | null
          metadata?: Json
          min_duration_seconds?: number
          parent_item_id?: string | null
          planned_day_id?: string | null
          position?: number
          routine_color?: string | null
          source?: string
          start_time?: string | null
          start_time_is_fixed?: boolean
          symbol?: string | null
          template_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "planned_day_items_parent_item_id_fkey"
            columns: ["parent_item_id"]
            isOneToOne: false
            referencedRelation: "planned_day_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planned_day_items_planned_day_id_fkey"
            columns: ["planned_day_id"]
            isOneToOne: false
            referencedRelation: "planned_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planned_day_items_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "day_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      planned_days: {
        Row: {
          cleared_at: string | null
          created_at: string
          created_by: string | null
          day_type: string
          day_type_source: string
          family_id: string
          generated_at: string | null
          generated_by: string | null
          id: string
          is_deleted: boolean
          is_locked: boolean
          metadata: Json
          model: string | null
          plan_date: string
          prompt_hash: string | null
          source: string
          status: string
          template_id: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          cleared_at?: string | null
          created_at?: string
          created_by?: string | null
          day_type?: string
          day_type_source?: string
          family_id: string
          generated_at?: string | null
          generated_by?: string | null
          id?: string
          is_deleted?: boolean
          is_locked?: boolean
          metadata?: Json
          model?: string | null
          plan_date: string
          prompt_hash?: string | null
          source?: string
          status?: string
          template_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          cleared_at?: string | null
          created_at?: string
          created_by?: string | null
          day_type?: string
          day_type_source?: string
          family_id?: string
          generated_at?: string | null
          generated_by?: string | null
          id?: string
          is_deleted?: boolean
          is_locked?: boolean
          metadata?: Json
          model?: string | null
          plan_date?: string
          prompt_hash?: string | null
          source?: string
          status?: string
          template_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      planner_items: {
        Row: {
          activity_concept_id: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          day_segment: string
          end_time: string | null
          family_id: string
          id: string
          is_deleted: boolean
          locked_until: string | null
          metadata: Json
          min_duration_seconds: number
          position: number
          scheduled_for: string
          start_time: string | null
          started_at: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          activity_concept_id: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          day_segment?: string
          end_time?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          locked_until?: string | null
          metadata?: Json
          min_duration_seconds?: number
          position: number
          scheduled_for?: string
          start_time?: string | null
          started_at?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          activity_concept_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          day_segment?: string
          end_time?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          locked_until?: string | null
          metadata?: Json
          min_duration_seconds?: number
          position?: number
          scheduled_for?: string
          start_time?: string | null
          started_at?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "planner_items_activity_concept_id_fkey"
            columns: ["activity_concept_id"]
            isOneToOne: false
            referencedRelation: "activity_concepts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planner_items_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          created_by: string | null
          display_name: string | null
          family_id: string | null
          id: string
          is_deleted: boolean
          locale: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          created_by?: string | null
          display_name?: string | null
          family_id?: string | null
          id: string
          is_deleted?: boolean
          locale?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          created_by?: string | null
          display_name?: string | null
          family_id?: string | null
          id?: string
          is_deleted?: boolean
          locale?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_routine_items: {
        Row: {
          concept_key: string
          created_at: string
          day_segment: string
          estimated_duration_minutes: number | null
          family_id: string
          id: string
          label: string
          min_duration_seconds: number
          position: number
          saved_routine_id: string
          symbol: string
        }
        Insert: {
          concept_key: string
          created_at?: string
          day_segment?: string
          estimated_duration_minutes?: number | null
          family_id: string
          id?: string
          label: string
          min_duration_seconds?: number
          position?: number
          saved_routine_id: string
          symbol?: string
        }
        Update: {
          concept_key?: string
          created_at?: string
          day_segment?: string
          estimated_duration_minutes?: number | null
          family_id?: string
          id?: string
          label?: string
          min_duration_seconds?: number
          position?: number
          saved_routine_id?: string
          symbol?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_routine_items_saved_routine_id_fkey"
            columns: ["saved_routine_id"]
            isOneToOne: false
            referencedRelation: "saved_routines"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_routines: {
        Row: {
          created_at: string
          created_by: string | null
          family_id: string
          id: string
          is_archived: boolean
          is_deleted: boolean
          name: string
          routine_color: string
          symbol: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          family_id: string
          id?: string
          is_archived?: boolean
          is_deleted?: boolean
          name: string
          routine_color?: string
          symbol?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          family_id?: string
          id?: string
          is_archived?: boolean
          is_deleted?: boolean
          name?: string
          routine_color?: string
          symbol?: string
          updated_at?: string
        }
        Relationships: []
      }
      sleep_circadian_signals_daily: {
        Row: {
          alert_kind: string | null
          computed_at: string
          created_at: string
          day_date: string
          drift_minutes_vs_7d: number | null
          family_id: string
          id: string
          metadata: Json
          sleep_minutes: number | null
          sleep_phase_dominant: string | null
          sleep_score_avg: number | null
          updated_at: string
        }
        Insert: {
          alert_kind?: string | null
          computed_at?: string
          created_at?: string
          day_date: string
          drift_minutes_vs_7d?: number | null
          family_id: string
          id?: string
          metadata?: Json
          sleep_minutes?: number | null
          sleep_phase_dominant?: string | null
          sleep_score_avg?: number | null
          updated_at?: string
        }
        Update: {
          alert_kind?: string | null
          computed_at?: string
          created_at?: string
          day_date?: string
          drift_minutes_vs_7d?: number | null
          family_id?: string
          id?: string
          metadata?: Json
          sleep_minutes?: number | null
          sleep_phase_dominant?: string | null
          sleep_score_avg?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      sleep_phase_segments: {
        Row: {
          created_at: string
          created_by: string | null
          ended_at: string
          family_id: string
          id: string
          is_deleted: boolean
          metadata: Json
          phase: string | null
          sleep_session_id: string
          started_at: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          ended_at: string
          family_id: string
          id?: string
          is_deleted?: boolean
          metadata?: Json
          phase?: string | null
          sleep_session_id: string
          started_at: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ended_at?: string
          family_id?: string
          id?: string
          is_deleted?: boolean
          metadata?: Json
          phase?: string | null
          sleep_session_id?: string
          started_at?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sleep_phase_segments_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sleep_phase_segments_sleep_session_id_fkey"
            columns: ["sleep_session_id"]
            isOneToOne: false
            referencedRelation: "sleep_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      sleep_sessions: {
        Row: {
          created_at: string
          created_by: string | null
          duration_minutes: number | null
          ended_at: string | null
          family_id: string
          id: string
          is_deleted: boolean
          metadata: Json
          sleep_score: number | null
          source: string | null
          started_at: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          duration_minutes?: number | null
          ended_at?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          metadata?: Json
          sleep_score?: number | null
          source?: string | null
          started_at: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          duration_minutes?: number | null
          ended_at?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          metadata?: Json
          sleep_score?: number | null
          source?: string | null
          started_at?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sleep_sessions_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_messages: {
        Row: {
          ai_proposal_id: string | null
          body: string
          created_at: string
          direction: string
          family_id: string
          from_e164: string
          id: string
          occurred_at: string
          to_e164: string
          twilio_sid: string | null
        }
        Insert: {
          ai_proposal_id?: string | null
          body: string
          created_at?: string
          direction: string
          family_id: string
          from_e164: string
          id?: string
          occurred_at?: string
          to_e164: string
          twilio_sid?: string | null
        }
        Update: {
          ai_proposal_id?: string | null
          body?: string
          created_at?: string
          direction?: string
          family_id?: string
          from_e164?: string
          id?: string
          occurred_at?: string
          to_e164?: string
          twilio_sid?: string | null
        }
        Relationships: []
      }
      social_contacts: {
        Row: {
          aliases: string[]
          created_at: string
          created_by: string | null
          display_name: string
          family_id: string
          id: string
          is_deleted: boolean
          notes: string | null
          relationship: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          aliases?: string[]
          created_at?: string
          created_by?: string | null
          display_name: string
          family_id: string
          id?: string
          is_deleted?: boolean
          notes?: string | null
          relationship?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          aliases?: string[]
          created_at?: string
          created_by?: string | null
          display_name?: string
          family_id?: string
          id?: string
          is_deleted?: boolean
          notes?: string | null
          relationship?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      social_interactions: {
        Row: {
          contact_id: string
          created_at: string
          evidence: string | null
          family_id: string
          id: string
          is_deleted: boolean
          metadata: Json
          model: string | null
          occurred_on: string
          outcome: string
          planner_item_id: string | null
          updated_at: string
        }
        Insert: {
          contact_id: string
          created_at?: string
          evidence?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          metadata?: Json
          model?: string | null
          occurred_on: string
          outcome?: string
          planner_item_id?: string | null
          updated_at?: string
        }
        Update: {
          contact_id?: string
          created_at?: string
          evidence?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          metadata?: Json
          model?: string | null
          occurred_on?: string
          outcome?: string
          planner_item_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_interactions_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "social_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      special_interests: {
        Row: {
          created_at: string
          faded_at: string | null
          family_id: string
          id: string
          intensity: number
          is_deleted: boolean
          metadata: Json
          source: string
          started_at: string
          tag: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          faded_at?: string | null
          family_id: string
          id?: string
          intensity?: number
          is_deleted?: boolean
          metadata?: Json
          source?: string
          started_at?: string
          tag: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          faded_at?: string | null
          family_id?: string
          id?: string
          intensity?: number
          is_deleted?: boolean
          metadata?: Json
          source?: string
          started_at?: string
          tag?: string
          updated_at?: string
        }
        Relationships: []
      }
      suggested_activity_queue: {
        Row: {
          acted_at: string | null
          activity_concept_id: string | null
          bridge_from_interest: string | null
          confidence: number | null
          created_at: string
          family_id: string
          id: string
          metadata: Json
          position: number
          rationale: string | null
          served_at: string | null
          source_memory_ids: string[]
          status: string
          thought_id: string | null
          title: string
          updated_at: string
          valid_until: string | null
        }
        Insert: {
          acted_at?: string | null
          activity_concept_id?: string | null
          bridge_from_interest?: string | null
          confidence?: number | null
          created_at?: string
          family_id: string
          id?: string
          metadata?: Json
          position: number
          rationale?: string | null
          served_at?: string | null
          source_memory_ids?: string[]
          status?: string
          thought_id?: string | null
          title: string
          updated_at?: string
          valid_until?: string | null
        }
        Update: {
          acted_at?: string | null
          activity_concept_id?: string | null
          bridge_from_interest?: string | null
          confidence?: number | null
          created_at?: string
          family_id?: string
          id?: string
          metadata?: Json
          position?: number
          rationale?: string | null
          served_at?: string | null
          source_memory_ids?: string[]
          status?: string
          thought_id?: string | null
          title?: string
          updated_at?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "suggested_activity_queue_activity_concept_id_fkey"
            columns: ["activity_concept_id"]
            isOneToOne: false
            referencedRelation: "activity_concepts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "suggested_activity_queue_thought_id_fkey"
            columns: ["thought_id"]
            isOneToOne: false
            referencedRelation: "agent_thoughts"
            referencedColumns: ["id"]
          },
        ]
      }
      symbol_assets: {
        Row: {
          activity_concept_id: string
          alt_text: string
          created_at: string
          created_by: string | null
          family_id: string
          id: string
          is_deleted: boolean
          metadata: Json
          storage_path: string
          symbol_set_id: string
          updated_at: string
          updated_by: string | null
          visual_complexity: number
        }
        Insert: {
          activity_concept_id: string
          alt_text: string
          created_at?: string
          created_by?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          metadata?: Json
          storage_path: string
          symbol_set_id: string
          updated_at?: string
          updated_by?: string | null
          visual_complexity?: number
        }
        Update: {
          activity_concept_id?: string
          alt_text?: string
          created_at?: string
          created_by?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          metadata?: Json
          storage_path?: string
          symbol_set_id?: string
          updated_at?: string
          updated_by?: string | null
          visual_complexity?: number
        }
        Relationships: [
          {
            foreignKeyName: "symbol_assets_activity_concept_id_fkey"
            columns: ["activity_concept_id"]
            isOneToOne: false
            referencedRelation: "activity_concepts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "symbol_assets_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "symbol_assets_symbol_set_id_fkey"
            columns: ["symbol_set_id"]
            isOneToOne: false
            referencedRelation: "symbol_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      symbol_sets: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          design_prompt: string | null
          family_id: string
          id: string
          is_deleted: boolean
          is_system: boolean
          license_notes: string | null
          name: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          design_prompt?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          is_system?: boolean
          license_notes?: string | null
          name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          design_prompt?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          is_system?: boolean
          license_notes?: string | null
          name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "symbol_sets_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      template_items: {
        Row: {
          activity_concept_id: string
          created_at: string
          created_by: string | null
          day_segment: string
          end_time: string | null
          family_id: string
          id: string
          is_deleted: boolean
          metadata: Json
          min_duration_seconds: number
          position: number
          start_time: string | null
          template_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          activity_concept_id: string
          created_at?: string
          created_by?: string | null
          day_segment?: string
          end_time?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          metadata?: Json
          min_duration_seconds?: number
          position: number
          start_time?: string | null
          template_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          activity_concept_id?: string
          created_at?: string
          created_by?: string | null
          day_segment?: string
          end_time?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          metadata?: Json
          min_duration_seconds?: number
          position?: number
          start_time?: string | null
          template_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "template_items_activity_concept_id_fkey"
            columns: ["activity_concept_id"]
            isOneToOne: false
            referencedRelation: "activity_concepts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "template_items_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "template_items_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "templates"
            referencedColumns: ["id"]
          },
        ]
      }
      templates: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          family_id: string
          id: string
          is_deleted: boolean
          name: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "templates_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      tracked_metric_cadence: {
        Row: {
          cadence_days: number
          created_at: string
          enabled: boolean
          id: string
          metric_key: string
          updated_at: string
        }
        Insert: {
          cadence_days: number
          created_at?: string
          enabled?: boolean
          id?: string
          metric_key: string
          updated_at?: string
        }
        Update: {
          cadence_days?: number
          created_at?: string
          enabled?: boolean
          id?: string
          metric_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      unified_messages: {
        Row: {
          ai_proposal_id: string | null
          body: string
          core_identity_id: string | null
          created_at: string
          family_id: string
          id: string
          in_reply_to_id: string | null
          message_class: string
          metadata: Json
          occurred_at: string
          sender_type: string
          sms_message_id: string | null
          source: string
          tool_calls: Json
          user_id: string | null
        }
        Insert: {
          ai_proposal_id?: string | null
          body: string
          core_identity_id?: string | null
          created_at?: string
          family_id: string
          id?: string
          in_reply_to_id?: string | null
          message_class?: string
          metadata?: Json
          occurred_at?: string
          sender_type: string
          sms_message_id?: string | null
          source: string
          tool_calls?: Json
          user_id?: string | null
        }
        Update: {
          ai_proposal_id?: string | null
          body?: string
          core_identity_id?: string | null
          created_at?: string
          family_id?: string
          id?: string
          in_reply_to_id?: string | null
          message_class?: string
          metadata?: Json
          occurred_at?: string
          sender_type?: string
          sms_message_id?: string | null
          source?: string
          tool_calls?: Json
          user_id?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          created_by: string | null
          family_id: string
          id: string
          is_deleted: boolean
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_ledger: {
        Row: {
          cents_delta: number
          created_at: string
          created_by: string | null
          family_id: string
          fish_delta: number
          id: string
          kind: string
          metadata: Json
          module_slug: string | null
          run_id: string | null
          stripe_payment_intent_id: string | null
        }
        Insert: {
          cents_delta: number
          created_at?: string
          created_by?: string | null
          family_id: string
          fish_delta: number
          id?: string
          kind: string
          metadata?: Json
          module_slug?: string | null
          run_id?: string | null
          stripe_payment_intent_id?: string | null
        }
        Update: {
          cents_delta?: number
          created_at?: string
          created_by?: string | null
          family_id?: string
          fish_delta?: number
          id?: string
          kind?: string
          metadata?: Json
          module_slug?: string | null
          run_id?: string | null
          stripe_payment_intent_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wallet_ledger_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      web_push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          expired_at: string | null
          family_id: string
          id: string
          last_used_at: string | null
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          expired_at?: string | null
          family_id: string
          id?: string
          last_used_at?: string | null
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          expired_at?: string | null
          family_id?: string
          id?: string
          last_used_at?: string | null
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "web_push_subscriptions_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      wallet_balance: {
        Row: {
          cents_balance: number | null
          family_id: string | null
          fish_balance: number | null
          last_ledger_at: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wallet_ledger_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _wake_agent_event: {
        Args: { p_event_type: string; p_family_id: string; p_payload: Json }
        Returns: undefined
      }
      backfill_rollup_ghosts: {
        Args: { p_dry_run?: boolean }
        Returns: {
          action: string
          avg_value: number
          day: string
          document_title: string
          family_id: string
          metric_key: string
          metric_type_id: string
          observed_at: string
          resolved_source: string
          source_document_id: string
          unit: string
        }[]
      }
      brain_rule_numeric: {
        Args: { p_default: number; p_family_id: string; p_key: string }
        Returns: number
      }
      can_manage_family: { Args: { _family_id: string }; Returns: boolean }
      close_out_activity_biometrics: { Args: never; Returns: number }
      has_role: {
        Args: {
          _family_id: string
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_family_member: { Args: { _family_id: string }; Returns: boolean }
      is_family_super_admin: { Args: { _family_id: string }; Returns: boolean }
      list_public_tables: {
        Args: never
        Returns: {
          table_name: string
        }[]
      }
      match_memory_chunks: {
        Args: {
          _family_id: string
          _from_date?: string
          _match_count?: number
          _query_embedding: string
          _to_date?: string
        }
        Returns: {
          content: string
          id: string
          metadata: Json
          similarity: number
          source_date: string
          source_id: string
          source_type: string
        }[]
      }
      purge_health_raw: { Args: never; Returns: number }
      refresh_day_index: {
        Args: { _day: string; _family_id: string }
        Returns: undefined
      }
      replace_today_planner_queue: {
        Args: {
          _actor_user_id?: string
          _family_id: string
          _items: Json
          _scheduled_for?: string
        }
        Returns: undefined
      }
      rollup_health_daily: { Args: never; Returns: number }
      rollup_health_minute: { Args: never; Returns: number }
      run_watchdog_canary_sql: { Args: never; Returns: undefined }
      system_append_planned_day_item: {
        Args: {
          _activity_concept_id: string
          _ai_rationale: string
          _concept_key: string
          _day_segment: string
          _estimated_duration_minutes: number
          _family_id: string
          _idempotency_key: string
          _idempotency_value: string
          _insert_at_position: number
          _insert_at_top: boolean
          _is_locked: boolean
          _label: string
          _metadata: Json
          _min_duration_seconds: number
          _parent_item_id: string
          _plan_date: string
          _source: string
          _start_time: string
          _symbol: string
        }
        Returns: {
          already_exists: boolean
          day_locked: boolean
          item_id: string
        }[]
      }
    }
    Enums: {
      agent_rca_action:
        | "retry_now"
        | "disable_goal"
        | "escalate_to_po"
        | "no_action"
      app_role: "admin" | "caregiver" | "viewer"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      agent_rca_action: [
        "retry_now",
        "disable_goal",
        "escalate_to_po",
        "no_action",
      ],
      app_role: ["admin", "caregiver", "viewer"],
    },
  },
} as const
