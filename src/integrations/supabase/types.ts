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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          after_battery: string | null
          afterglow_override: string | null
          afterglow_tendency: string | null
          autolog_enabled: boolean
          autolog_kind: string | null
          autolog_prompt_key: string | null
          behavior_notes: string | null
          category: string | null
          child_choice_mode: string
          child_choice_released: boolean | null
          cognitive_load: string | null
          cognitive_load_int: number | null
          color: string | null
          concept_key: string
          created_at: string
          created_by: string | null
          default_estimated_duration_minutes: number | null
          default_min_duration_seconds: number
          default_safe_space: boolean
          deleted_at: string | null
          demand_level: string | null
          demand_needs_review: boolean
          energy_delta: number | null
          energy_impact: string | null
          energy_model_v2_needs_review: boolean
          energy_step_v2: string | null
          family_id: string
          field_overrides: Json
          flow_choice_released: boolean | null
          focus_icon: string | null
          hyperfocus_risk: boolean
          id: string
          is_bedtime: boolean | null
          is_deleted: boolean
          label: string
          location: string | null
          location_id: string | null
          micro_step_seconds: number | null
          micro_steps_hands_off: boolean
          micro_steps_mode: string
          parent_concept_id: string | null
          priority: number
          requires_transition_support: boolean
          source_locale: string
          start_feel: string | null
          step_position: number | null
          tags: string[]
          two_axis_review_reason: string | null
          updated_at: string
          updated_by: string | null
          version: number
          voice_label: string | null
          voice_state: string
        }
        Insert: {
          activity_prompt?: string | null
          after_battery?: string | null
          afterglow_override?: string | null
          afterglow_tendency?: string | null
          autolog_enabled?: boolean
          autolog_kind?: string | null
          autolog_prompt_key?: string | null
          behavior_notes?: string | null
          category?: string | null
          child_choice_mode?: string
          child_choice_released?: boolean | null
          cognitive_load?: string | null
          cognitive_load_int?: number | null
          color?: string | null
          concept_key: string
          created_at?: string
          created_by?: string | null
          default_estimated_duration_minutes?: number | null
          default_min_duration_seconds?: number
          default_safe_space?: boolean
          deleted_at?: string | null
          demand_level?: string | null
          demand_needs_review?: boolean
          energy_delta?: number | null
          energy_impact?: string | null
          energy_model_v2_needs_review?: boolean
          energy_step_v2?: string | null
          family_id: string
          field_overrides?: Json
          flow_choice_released?: boolean | null
          focus_icon?: string | null
          hyperfocus_risk?: boolean
          id?: string
          is_bedtime?: boolean | null
          is_deleted?: boolean
          label: string
          location?: string | null
          location_id?: string | null
          micro_step_seconds?: number | null
          micro_steps_hands_off?: boolean
          micro_steps_mode?: string
          parent_concept_id?: string | null
          priority?: number
          requires_transition_support?: boolean
          source_locale?: string
          start_feel?: string | null
          step_position?: number | null
          tags?: string[]
          two_axis_review_reason?: string | null
          updated_at?: string
          updated_by?: string | null
          version?: number
          voice_label?: string | null
          voice_state?: string
        }
        Update: {
          activity_prompt?: string | null
          after_battery?: string | null
          afterglow_override?: string | null
          afterglow_tendency?: string | null
          autolog_enabled?: boolean
          autolog_kind?: string | null
          autolog_prompt_key?: string | null
          behavior_notes?: string | null
          category?: string | null
          child_choice_mode?: string
          child_choice_released?: boolean | null
          cognitive_load?: string | null
          cognitive_load_int?: number | null
          color?: string | null
          concept_key?: string
          created_at?: string
          created_by?: string | null
          default_estimated_duration_minutes?: number | null
          default_min_duration_seconds?: number
          default_safe_space?: boolean
          deleted_at?: string | null
          demand_level?: string | null
          demand_needs_review?: boolean
          energy_delta?: number | null
          energy_impact?: string | null
          energy_model_v2_needs_review?: boolean
          energy_step_v2?: string | null
          family_id?: string
          field_overrides?: Json
          flow_choice_released?: boolean | null
          focus_icon?: string | null
          hyperfocus_risk?: boolean
          id?: string
          is_bedtime?: boolean | null
          is_deleted?: boolean
          label?: string
          location?: string | null
          location_id?: string | null
          micro_step_seconds?: number | null
          micro_steps_hands_off?: boolean
          micro_steps_mode?: string
          parent_concept_id?: string | null
          priority?: number
          requires_transition_support?: boolean
          source_locale?: string
          start_feel?: string | null
          step_position?: number | null
          tags?: string[]
          two_axis_review_reason?: string | null
          updated_at?: string
          updated_by?: string | null
          version?: number
          voice_label?: string | null
          voice_state?: string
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
      agent_directives: {
        Row: {
          body: string
          config: Json
          created_at: string
          created_by: string | null
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
          description: string | null
          description_en: string | null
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
          title_en: string | null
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
          deleted_at?: string | null
          description?: string | null
          description_en?: string | null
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
          title_en?: string | null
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
          deleted_at?: string | null
          description?: string | null
          description_en?: string | null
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
          title_en?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
          family_id: string
          id: string
          name: string
        }
        Insert: {
          change_note?: string | null
          core_directive: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          family_id: string
          id?: string
          name?: string
        }
        Update: {
          change_note?: string | null
          core_directive?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          family_id?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      ai_prompt_versions: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          notes: string | null
          prompt_key: string
          version: number
        }
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          notes?: string | null
          prompt_key: string
          version: number
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          notes?: string | null
          prompt_key?: string
          version?: number
        }
        Relationships: []
      }
      ai_proposals: {
        Row: {
          accepted_fields: string[]
          core_identity_id: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
      analytics_daily_salt: {
        Row: {
          created_at: string
          day: string
          salt: string
        }
        Insert: {
          created_at?: string
          day: string
          salt: string
        }
        Update: {
          created_at?: string
          day?: string
          salt?: string
        }
        Relationships: []
      }
      analytics_events: {
        Row: {
          city: string | null
          country: string | null
          device: string | null
          event: string
          family_id: string | null
          id: number
          locale: string | null
          occurred_at: string
          path: string | null
          props: Json
          referrer_host: string | null
          region: string | null
          session_ref: string | null
          surface: string
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          visitor_hash: string
        }
        Insert: {
          city?: string | null
          country?: string | null
          device?: string | null
          event: string
          family_id?: string | null
          id?: number
          locale?: string | null
          occurred_at?: string
          path?: string | null
          props?: Json
          referrer_host?: string | null
          region?: string | null
          session_ref?: string | null
          surface?: string
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          visitor_hash: string
        }
        Update: {
          city?: string | null
          country?: string | null
          device?: string | null
          event?: string
          family_id?: string | null
          id?: number
          locale?: string | null
          occurred_at?: string
          path?: string | null
          props?: Json
          referrer_host?: string | null
          region?: string | null
          session_ref?: string | null
          surface?: string
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          visitor_hash?: string
        }
        Relationships: []
      }
      app_releases: {
        Row: {
          created_at: string
          id: string
          released_on: string
          status: string
          summary_de: string
          summary_en: string
          title_de: string
          title_en: string
          version: string
        }
        Insert: {
          created_at?: string
          id?: string
          released_on: string
          status?: string
          summary_de?: string
          summary_en?: string
          title_de?: string
          title_en?: string
          version: string
        }
        Update: {
          created_at?: string
          id?: string
          released_on?: string
          status?: string
          summary_de?: string
          summary_en?: string
          title_de?: string
          title_en?: string
          version?: string
        }
        Relationships: []
      }
      audit_events: {
        Row: {
          action: string
          actor_user_id: string | null
          after: Json | null
          before: Json | null
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
      billing_addresses: {
        Row: {
          city: string
          company: string | null
          country: string
          created_at: string
          family_id: string
          line1: string
          line2: string | null
          name: string
          postal_code: string
          updated_at: string
          updated_by: string | null
          vat_id: string | null
        }
        Insert: {
          city: string
          company?: string | null
          country: string
          created_at?: string
          family_id: string
          line1: string
          line2?: string | null
          name: string
          postal_code: string
          updated_at?: string
          updated_by?: string | null
          vat_id?: string | null
        }
        Update: {
          city?: string
          company?: string | null
          country?: string
          created_at?: string
          family_id?: string
          line1?: string
          line2?: string | null
          name?: string
          postal_code?: string
          updated_at?: string
          updated_by?: string | null
          vat_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "billing_addresses_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: true
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_customers: {
        Row: {
          access_plan: string | null
          cancelled_at: string | null
          created_at: string
          family_id: string
          first_paid_amount_cents: number | null
          id: string
          lifetime_paid_at: string | null
          lifetime_payment_intent_id: string | null
          metadata: Json
          refund_eligible_until: string | null
          refunded_at: string | null
          setup_paid_at: string | null
          setup_payment_intent_id: string | null
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          subscription_status: string | null
          updated_at: string
        }
        Insert: {
          access_plan?: string | null
          cancelled_at?: string | null
          created_at?: string
          family_id: string
          first_paid_amount_cents?: number | null
          id?: string
          lifetime_paid_at?: string | null
          lifetime_payment_intent_id?: string | null
          metadata?: Json
          refund_eligible_until?: string | null
          refunded_at?: string | null
          setup_paid_at?: string | null
          setup_payment_intent_id?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          subscription_status?: string | null
          updated_at?: string
        }
        Update: {
          access_plan?: string | null
          cancelled_at?: string | null
          created_at?: string
          family_id?: string
          first_paid_amount_cents?: number | null
          id?: string
          lifetime_paid_at?: string | null
          lifetime_payment_intent_id?: string | null
          metadata?: Json
          refund_eligible_until?: string | null
          refunded_at?: string | null
          setup_paid_at?: string | null
          setup_payment_intent_id?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          subscription_status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_customers_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_products: {
        Row: {
          amount_cents: number
          created_at: string
          currency: string
          fish_grant: number
          id: string
          is_active: boolean
          label: string
          livemode: boolean
          monthly_fish: number
          recurring_interval: string | null
          sku: string
          sort_order: number
          stripe_mode: string
          stripe_price_id: string | null
          updated_at: string
        }
        Insert: {
          amount_cents: number
          created_at?: string
          currency?: string
          fish_grant?: number
          id?: string
          is_active?: boolean
          label: string
          livemode?: boolean
          monthly_fish?: number
          recurring_interval?: string | null
          sku: string
          sort_order?: number
          stripe_mode: string
          stripe_price_id?: string | null
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          currency?: string
          fish_grant?: number
          id?: string
          is_active?: boolean
          label?: string
          livemode?: boolean
          monthly_fish?: number
          recurring_interval?: string | null
          sku?: string
          sort_order?: number
          stripe_mode?: string
          stripe_price_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      calendar_days: {
        Row: {
          created_at: string
          date: string
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
          display_name: string
          emergency_contact_enc: string | null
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
          deleted_at?: string | null
          display_name: string
          emergency_contact_enc?: string | null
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
          deleted_at?: string | null
          display_name?: string
          emergency_contact_enc?: string | null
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
      child_choice_stats: {
        Row: {
          activity_concept_id: string
          chosen_count: number
          created_at: string
          family_id: string
          id: string
          last_chosen_at: string | null
          last_veto_at: string | null
          updated_at: string
          veto_count: number
        }
        Insert: {
          activity_concept_id: string
          chosen_count?: number
          created_at?: string
          family_id: string
          id?: string
          last_chosen_at?: string | null
          last_veto_at?: string | null
          updated_at?: string
          veto_count?: number
        }
        Update: {
          activity_concept_id?: string
          chosen_count?: number
          created_at?: string
          family_id?: string
          id?: string
          last_chosen_at?: string | null
          last_veto_at?: string | null
          updated_at?: string
          veto_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "child_choice_stats_activity_concept_id_fkey"
            columns: ["activity_concept_id"]
            isOneToOne: false
            referencedRelation: "activity_concepts"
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
          deleted_at: string | null
          diagnosis: string | null
          display_name: string
          family_id: string
          freeform_notes: string | null
          id: string
          interests: string | null
          is_active: boolean
          is_deleted: boolean
          metadata: Json
          photo_path: string | null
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
          deleted_at?: string | null
          diagnosis?: string | null
          display_name?: string
          family_id: string
          freeform_notes?: string | null
          id?: string
          interests?: string | null
          is_active?: boolean
          is_deleted?: boolean
          metadata?: Json
          photo_path?: string | null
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
          deleted_at?: string | null
          diagnosis?: string | null
          display_name?: string
          family_id?: string
          freeform_notes?: string | null
          id?: string
          interests?: string | null
          is_active?: boolean
          is_deleted?: boolean
          metadata?: Json
          photo_path?: string | null
          pronouns?: string | null
          rules_of_engagement?: string | null
          sensory_profile?: string | null
          triggers?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      cms_block_revisions: {
        Row: {
          block_id: string
          content_md: string | null
          created_at: string
          created_by: string | null
          eyebrow: string | null
          id: string
          import_batch_id: string | null
          label: string
          page_id: string | null
        }
        Insert: {
          block_id: string
          content_md?: string | null
          created_at?: string
          created_by?: string | null
          eyebrow?: string | null
          id?: string
          import_batch_id?: string | null
          label?: string
          page_id?: string | null
        }
        Update: {
          block_id?: string
          content_md?: string | null
          created_at?: string
          created_by?: string | null
          eyebrow?: string | null
          id?: string
          import_batch_id?: string | null
          label?: string
          page_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cms_block_revisions_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "cms_page_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cms_block_revisions_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "cms_pages"
            referencedColumns: ["id"]
          },
        ]
      }
      cms_content_revisions: {
        Row: {
          asset_path: string | null
          author_id: string | null
          author_kind: string
          content: string | null
          created_at: string
          id: string
          locale: string
          target_id: string
          target_kind: string
        }
        Insert: {
          asset_path?: string | null
          author_id?: string | null
          author_kind?: string
          content?: string | null
          created_at?: string
          id?: string
          locale: string
          target_id: string
          target_kind: string
        }
        Update: {
          asset_path?: string | null
          author_id?: string | null
          author_kind?: string
          content?: string | null
          created_at?: string
          id?: string
          locale?: string
          target_id?: string
          target_kind?: string
        }
        Relationships: []
      }
      cms_features: {
        Row: {
          body_md: string
          catalog_copy_hash: string | null
          color_key: string
          created_at: string
          deleted_at: string | null
          headline: string
          hub_slug: string
          icon_key: string
          id: string
          image_path: string | null
          last_edit_token: string | null
          last_edited_by: string | null
          locale: string
          release_version: string | null
          seo_content_hash: string | null
          seo_description: string | null
          seo_title: string | null
          slug: string
          sort_order: number
          status: string
          study_slugs: string[]
          subheadline: string
          tier: string
          top_rank: number | null
          updated_at: string
        }
        Insert: {
          body_md?: string
          catalog_copy_hash?: string | null
          color_key?: string
          created_at?: string
          deleted_at?: string | null
          headline: string
          hub_slug: string
          icon_key?: string
          id?: string
          image_path?: string | null
          last_edit_token?: string | null
          last_edited_by?: string | null
          locale?: string
          release_version?: string | null
          seo_content_hash?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug: string
          sort_order?: number
          status?: string
          study_slugs?: string[]
          subheadline?: string
          tier?: string
          top_rank?: number | null
          updated_at?: string
        }
        Update: {
          body_md?: string
          catalog_copy_hash?: string | null
          color_key?: string
          created_at?: string
          deleted_at?: string | null
          headline?: string
          hub_slug?: string
          icon_key?: string
          id?: string
          image_path?: string | null
          last_edit_token?: string | null
          last_edited_by?: string | null
          locale?: string
          release_version?: string | null
          seo_content_hash?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug?: string
          sort_order?: number
          status?: string
          study_slugs?: string[]
          subheadline?: string
          tier?: string
          top_rank?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      cms_global_blocks: {
        Row: {
          block_type: string
          content_md: string | null
          created_at: string
          deleted_at: string | null
          global_key: string
          heading_tag: string | null
          headline_style: string
          id: string
          is_active: boolean
          label: string
          text_balanced: boolean
          updated_at: string
          variant: string | null
        }
        Insert: {
          block_type?: string
          content_md?: string | null
          created_at?: string
          deleted_at?: string | null
          global_key: string
          heading_tag?: string | null
          headline_style?: string
          id?: string
          is_active?: boolean
          label?: string
          text_balanced?: boolean
          updated_at?: string
          variant?: string | null
        }
        Update: {
          block_type?: string
          content_md?: string | null
          created_at?: string
          deleted_at?: string | null
          global_key?: string
          heading_tag?: string | null
          headline_style?: string
          id?: string
          is_active?: boolean
          label?: string
          text_balanced?: boolean
          updated_at?: string
          variant?: string | null
        }
        Relationships: []
      }
      cms_page_blocks: {
        Row: {
          block_key: string | null
          block_type: string
          catalog_copy_hash: string | null
          content_md: string | null
          created_at: string
          deleted_at: string | null
          eyebrow: string | null
          global_block_id: string | null
          global_key: string | null
          heading_tag: string | null
          headline_style: string
          hero_density: string | null
          id: string
          is_active: boolean
          is_required: boolean
          label: string
          last_edit_token: string | null
          last_edited_by: string | null
          notes: string | null
          page_id: string
          slot_key: string | null
          sort_order: number
          text_balanced: boolean
          updated_at: string
          variant: string | null
        }
        Insert: {
          block_key?: string | null
          block_type?: string
          catalog_copy_hash?: string | null
          content_md?: string | null
          created_at?: string
          deleted_at?: string | null
          eyebrow?: string | null
          global_block_id?: string | null
          global_key?: string | null
          heading_tag?: string | null
          headline_style?: string
          hero_density?: string | null
          id?: string
          is_active?: boolean
          is_required?: boolean
          label?: string
          last_edit_token?: string | null
          last_edited_by?: string | null
          notes?: string | null
          page_id: string
          slot_key?: string | null
          sort_order?: number
          text_balanced?: boolean
          updated_at?: string
          variant?: string | null
        }
        Update: {
          block_key?: string | null
          block_type?: string
          catalog_copy_hash?: string | null
          content_md?: string | null
          created_at?: string
          deleted_at?: string | null
          eyebrow?: string | null
          global_block_id?: string | null
          global_key?: string | null
          heading_tag?: string | null
          headline_style?: string
          hero_density?: string | null
          id?: string
          is_active?: boolean
          is_required?: boolean
          label?: string
          last_edit_token?: string | null
          last_edited_by?: string | null
          notes?: string | null
          page_id?: string
          slot_key?: string | null
          sort_order?: number
          text_balanced?: boolean
          updated_at?: string
          variant?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cms_page_blocks_global_block_fk"
            columns: ["global_block_id"]
            isOneToOne: false
            referencedRelation: "cms_global_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cms_page_blocks_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "cms_pages"
            referencedColumns: ["id"]
          },
        ]
      }
      cms_pages: {
        Row: {
          collection: string
          created_at: string
          deleted_at: string | null
          footer_column: number | null
          footer_label: string | null
          footer_sort: number
          founder_avatar_url: string | null
          gallery_items: Json
          hero_active: boolean
          hero_align: string | null
          hero_headline: string | null
          hero_image_url: string | null
          hero_subheadline: string | null
          id: string
          locale: string
          og_image_url: string | null
          seo_content_hash: string | null
          seo_description: string | null
          seo_title: string | null
          show_in_footer: boolean
          slug: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          collection?: string
          created_at?: string
          deleted_at?: string | null
          footer_column?: number | null
          footer_label?: string | null
          footer_sort?: number
          founder_avatar_url?: string | null
          gallery_items?: Json
          hero_active?: boolean
          hero_align?: string | null
          hero_headline?: string | null
          hero_image_url?: string | null
          hero_subheadline?: string | null
          id?: string
          locale?: string
          og_image_url?: string | null
          seo_content_hash?: string | null
          seo_description?: string | null
          seo_title?: string | null
          show_in_footer?: boolean
          slug: string
          status?: string
          title?: string
          updated_at?: string
        }
        Update: {
          collection?: string
          created_at?: string
          deleted_at?: string | null
          footer_column?: number | null
          footer_label?: string | null
          footer_sort?: number
          founder_avatar_url?: string | null
          gallery_items?: Json
          hero_active?: boolean
          hero_align?: string | null
          hero_headline?: string | null
          hero_image_url?: string | null
          hero_subheadline?: string | null
          id?: string
          locale?: string
          og_image_url?: string | null
          seo_content_hash?: string | null
          seo_description?: string | null
          seo_title?: string | null
          show_in_footer?: boolean
          slug?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      cms_text_overrides: {
        Row: {
          author_kind: string
          base_text: string | null
          content: string
          created_at: string
          id: string
          key: string
          locale: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          author_kind?: string
          base_text?: string | null
          content: string
          created_at?: string
          id?: string
          key: string
          locale: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          author_kind?: string
          base_text?: string | null
          content?: string
          created_at?: string
          id?: string
          key?: string
          locale?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      concept_registry: {
        Row: {
          concept_key: string
          created_at: string
          default_autolog_kind: string | null
          default_child_choice: boolean
          default_child_choice_mode: string
          default_energy_delta: number | null
          default_energy_impact: string | null
          default_flow_choice: boolean
          focus_icon: string | null
          is_canonical: boolean
          label_de: string
          label_en: string
          origin_family_id: string | null
          retired_at: string | null
          tags: string[]
          updated_at: string
        }
        Insert: {
          concept_key: string
          created_at?: string
          default_autolog_kind?: string | null
          default_child_choice?: boolean
          default_child_choice_mode?: string
          default_energy_delta?: number | null
          default_energy_impact?: string | null
          default_flow_choice?: boolean
          focus_icon?: string | null
          is_canonical?: boolean
          label_de: string
          label_en: string
          origin_family_id?: string | null
          retired_at?: string | null
          tags?: string[]
          updated_at?: string
        }
        Update: {
          concept_key?: string
          created_at?: string
          default_autolog_kind?: string | null
          default_child_choice?: boolean
          default_child_choice_mode?: string
          default_energy_delta?: number | null
          default_energy_impact?: string | null
          default_flow_choice?: boolean
          focus_icon?: string | null
          is_canonical?: boolean
          label_de?: string
          label_en?: string
          origin_family_id?: string | null
          retired_at?: string | null
          tags?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      concept_registry_requests: {
        Row: {
          concept_key: string
          created_at: string
          family_id: string
          id: string
          kind: string
          label_de: string
          label_en: string
          rationale: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          updated_at: string
        }
        Insert: {
          concept_key: string
          created_at?: string
          family_id: string
          id?: string
          kind?: string
          label_de: string
          label_en: string
          rationale?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          concept_key?: string
          created_at?: string
          family_id?: string
          id?: string
          kind?: string
          label_de?: string
          label_en?: string
          rationale?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "concept_registry_requests_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      content_translations: {
        Row: {
          created_at: string
          entity_id: string
          entity_type: string
          family_id: string | null
          field: string
          id: string
          locale: string
          source_hash: string
          status: string
          text: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          entity_id: string
          entity_type: string
          family_id?: string | null
          field: string
          id?: string
          locale: string
          source_hash: string
          status?: string
          text: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          entity_type?: string
          family_id?: string | null
          field?: string
          id?: string
          locale?: string
          source_hash?: string
          status?: string
          text?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_translations_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_logbook_entries: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          entry_date: string
          family_id: string
          id: string
          is_deleted: boolean
          metadata: Json
          mood_rating: number | null
          notes: string | null
          planned_day_item_id: string | null
          sleep_rating: number | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          entry_date: string
          family_id: string
          id?: string
          is_deleted?: boolean
          metadata?: Json
          mood_rating?: number | null
          notes?: string | null
          planned_day_item_id?: string | null
          sleep_rating?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          entry_date?: string
          family_id?: string
          id?: string
          is_deleted?: boolean
          metadata?: Json
          mood_rating?: number | null
          notes?: string | null
          planned_day_item_id?: string | null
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
          deleted_at: string | null
          entry_date: string
          family_id: string
          id: string
          is_archived: boolean
          is_deleted: boolean
          metadata: Json
          metric_kind: string
          planned_day_item_id: string | null
          updated_at: string
          updated_by: string | null
          value_numeric: number | null
          value_text: string | null
        }
        Insert: {
          created_at?: string
          created_by: string
          deleted_at?: string | null
          entry_date: string
          family_id: string
          id?: string
          is_archived?: boolean
          is_deleted?: boolean
          metadata?: Json
          metric_kind: string
          planned_day_item_id?: string | null
          updated_at?: string
          updated_by?: string | null
          value_numeric?: number | null
          value_text?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          entry_date?: string
          family_id?: string
          id?: string
          is_archived?: boolean
          is_deleted?: boolean
          metadata?: Json
          metric_kind?: string
          planned_day_item_id?: string | null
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
          deleted_at: string | null
          family_id: string
          level: number
          metadata: Json
          recipient_user_id: string | null
          sent_at: string
          target_date: string
        }
        Insert: {
          channel: string
          deleted_at?: string | null
          family_id: string
          level: number
          metadata?: Json
          recipient_user_id?: string | null
          sent_at?: string
          target_date: string
        }
        Update: {
          channel?: string
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
      day_flow_events: {
        Row: {
          created_at: string
          created_by: string | null
          episode_id: string | null
          event_type: string
          family_id: string
          id: string
          idempotency_key: string
          item_id: string | null
          label_snapshot: string | null
          occurred_at: string
          payload: Json
          planned_day_id: string
          related_item_id: string | null
          revision: number
          sequence_no: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          episode_id?: string | null
          event_type: string
          family_id: string
          id?: string
          idempotency_key: string
          item_id?: string | null
          label_snapshot?: string | null
          occurred_at?: string
          payload?: Json
          planned_day_id: string
          related_item_id?: string | null
          revision: number
          sequence_no: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          episode_id?: string | null
          event_type?: string
          family_id?: string
          id?: string
          idempotency_key?: string
          item_id?: string | null
          label_snapshot?: string | null
          occurred_at?: string
          payload?: Json
          planned_day_id?: string
          related_item_id?: string | null
          revision?: number
          sequence_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "day_flow_events_planned_day_id_fkey"
            columns: ["planned_day_id"]
            isOneToOne: false
            referencedRelation: "planned_days"
            referencedColumns: ["id"]
          },
        ]
      }
      day_index: {
        Row: {
          day_date: string
          deleted_at: string | null
          document_count: number
          dominant_symbol_set_id: string | null
          dominant_tags: string[]
          energy_snapshot: Json | null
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
          deleted_at?: string | null
          document_count?: number
          dominant_symbol_set_id?: string | null
          dominant_tags?: string[]
          energy_snapshot?: Json | null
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
          deleted_at?: string | null
          document_count?: number
          dominant_symbol_set_id?: string | null
          dominant_tags?: string[]
          energy_snapshot?: Json | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
          end_time: string | null
          energy_delta: number | null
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
          deleted_at?: string | null
          end_time?: string | null
          energy_delta?: number | null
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
          deleted_at?: string | null
          end_time?: string | null
          energy_delta?: number | null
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
      day_template_snapshots: {
        Row: {
          created_at: string
          family_id: string
          id: string
          item_count: number
          items: Json
          reason: string
          template_id: string
        }
        Insert: {
          created_at?: string
          family_id: string
          id?: string
          item_count?: number
          items?: Json
          reason: string
          template_id: string
        }
        Update: {
          created_at?: string
          family_id?: string
          id?: string
          item_count?: number
          items?: Json
          reason?: string
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "day_template_snapshots_template_id_fkey"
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
      demo_sandbox_state: {
        Row: {
          created_at: string
          deferred_at: string | null
          duration_ms: number | null
          family_id: string
          finished_at: string | null
          id: string
          last_full_reset_at: string | null
          last_reset_at: string
          last_result: Json
          last_visitor_activity_at: string | null
          mode: string
          ok: boolean
          started_at: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          deferred_at?: string | null
          duration_ms?: number | null
          family_id: string
          finished_at?: string | null
          id?: string
          last_full_reset_at?: string | null
          last_reset_at?: string
          last_result?: Json
          last_visitor_activity_at?: string | null
          mode?: string
          ok?: boolean
          started_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          deferred_at?: string | null
          duration_ms?: number | null
          family_id?: string
          finished_at?: string | null
          id?: string
          last_full_reset_at?: string | null
          last_reset_at?: string
          last_result?: Json
          last_visitor_activity_at?: string | null
          mode?: string
          ok?: boolean
          started_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "demo_sandbox_state_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: true
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      demo_session_pool: {
        Row: {
          access_token: string
          claimed_at: string | null
          created_at: string
          expires_at: string
          id: string
          refresh_token: string
          updated_at: string
        }
        Insert: {
          access_token: string
          claimed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          refresh_token: string
          updated_at?: string
        }
        Update: {
          access_token?: string
          claimed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          refresh_token?: string
          updated_at?: string
        }
        Relationships: []
      }
      dev_test_credentials: {
        Row: {
          created_at: string
          deleted_at: string | null
          email: string
          family_id: string
          password: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          email: string
          family_id: string
          password: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          clinical_notes_enc: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          document_date: string | null
          document_type: string | null
          family_id: string
          file_size_bytes: number | null
          id: string
          is_deleted: boolean
          metadata: Json
          mime_type: string
          planned_day_item_id: string | null
          storage_bucket: string
          storage_path: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          clinical_notes_enc?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          document_date?: string | null
          document_type?: string | null
          family_id: string
          file_size_bytes?: number | null
          id?: string
          is_deleted?: boolean
          metadata?: Json
          mime_type?: string
          planned_day_item_id?: string | null
          storage_bucket?: string
          storage_path: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          clinical_notes_enc?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          document_date?: string | null
          document_type?: string | null
          family_id?: string
          file_size_bytes?: number | null
          id?: string
          is_deleted?: boolean
          metadata?: Json
          mime_type?: string
          planned_day_item_id?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      event_logs: {
        Row: {
          activity_concept_id: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
          erasure_requested_at: string | null
          erasure_requested_by: string | null
          family_environment: string
          id: string
          is_deleted: boolean
          is_demo_master: boolean
          is_demo_sandbox: boolean
          is_onboarding_template: boolean
          is_public_demo: boolean
          is_synthetic: boolean
          name: string
          offboarding_reason: string | null
          onboarding_seeded_at: string | null
          purged_at: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          active_symbol_set_id?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          erasure_requested_at?: string | null
          erasure_requested_by?: string | null
          family_environment?: string
          id?: string
          is_deleted?: boolean
          is_demo_master?: boolean
          is_demo_sandbox?: boolean
          is_onboarding_template?: boolean
          is_public_demo?: boolean
          is_synthetic?: boolean
          name: string
          offboarding_reason?: string | null
          onboarding_seeded_at?: string | null
          purged_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active_symbol_set_id?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          erasure_requested_at?: string | null
          erasure_requested_by?: string | null
          family_environment?: string
          id?: string
          is_deleted?: boolean
          is_demo_master?: boolean
          is_demo_sandbox?: boolean
          is_onboarding_template?: boolean
          is_public_demo?: boolean
          is_synthetic?: boolean
          name?: string
          offboarding_reason?: string | null
          onboarding_seeded_at?: string | null
          purged_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
      family_onboarding: {
        Row: {
          completed_at: string | null
          completed_steps: Json
          current_step: string
          family_id: string
          skipped_steps: Json
          started_at: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          completed_at?: string | null
          completed_steps?: Json
          current_step?: string
          family_id: string
          skipped_steps?: Json
          started_at?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          completed_at?: string | null
          completed_steps?: Json
          current_step?: string
          family_id?: string
          skipped_steps?: Json
          started_at?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "family_onboarding_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: true
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      family_settings: {
        Row: {
          afterglow_factor: number
          afterglow_learned_for: string | null
          ai_autofill_enabled: boolean
          ai_paused_until: string | null
          apple_health_token: string | null
          apple_health_token_set_at: string | null
          auto_holiday_day_type: string
          autolog_enabled: boolean
          autolog_idle_close_seconds: number
          autolog_voice_default: boolean
          backfill_threshold_months: number
          bear_unread_at: string | null
          brain_rules: Json
          brand_logo_url: string | null
          calendar_mode: string
          child_cloned_voice_id: string | null
          child_voice_consent_at: string | null
          child_voice_consent_by: string | null
          child_voice_intro_at: string | null
          child_voice_mode: string
          child_voice_sample_paths: Json
          child_voice_samples: Json
          created_at: string
          created_by: string | null
          daily_reminders_enabled: boolean
          deleted_at: string | null
          drive_inbox_folder_id: string | null
          drive_processed_folder_id: string | null
          energy_settings: Json
          family_id: string
          feature_flags: Json
          heartbeat_interval_minutes: number
          heartbeat_ran_at: string | null
          id: string
          is_deleted: boolean
          is_heartbeat_paused: boolean
          kid_bear_presence: string
          kid_exit_hold_seconds_phone: number
          kid_exit_hold_seconds_tablet: number
          kid_focus_lock: boolean
          kid_locale: string | null
          kid_night_latest_wake: string | null
          kid_night_paused_at: string | null
          kid_night_quick_concepts: string[]
          kid_night_released_at: string | null
          kid_night_released_by: string | null
          kid_night_started_at: string | null
          kid_parent_button_enabled: boolean
          kid_parent_button_icon: string | null
          kid_parent_button_text: string | null
          kid_streak_enabled: boolean
          kid_streak_state: Json
          kid_view_routine_display: string
          kid_view_theme_switcher: boolean
          kid_view_timers_disabled: boolean
          kid_view_upcoming_count: number | null
          kid_view_veto_enabled: boolean
          kid_view_voice_enabled: boolean
          live_day_override_date: string | null
          live_day_override_set_at: string | null
          metadata: Json
          night_mode_enabled: boolean
          night_mode_type: string
          nightly_hr_watchdog_enabled: boolean
          parent_talk_audio_requires_tap: boolean
          parent_talk_bear_requires_tap: boolean
          proactive_prep_enabled: boolean
          proactive_prep_lead_days: number
          region_code: string
          reminder_sms_days_before: number
          reminder_web_days_before: number
          system_output_language: string
          talk_theme_set_id: string | null
          template_auto_update_approval: string
          template_auto_update_last_run_on: string | null
          template_auto_update_mode: string
          timezone: string
          updated_at: string
          updated_by: string | null
          voice_auto_announce: boolean
          voice_child_talker: boolean
          voice_child_voice_id: string
          voice_tap_to_speak: boolean
          wake_up_time: string
          wallet_fish_low_water_mark: number
        }
        Insert: {
          afterglow_factor?: number
          afterglow_learned_for?: string | null
          ai_autofill_enabled?: boolean
          ai_paused_until?: string | null
          apple_health_token?: string | null
          apple_health_token_set_at?: string | null
          auto_holiday_day_type?: string
          autolog_enabled?: boolean
          autolog_idle_close_seconds?: number
          autolog_voice_default?: boolean
          backfill_threshold_months?: number
          bear_unread_at?: string | null
          brain_rules?: Json
          brand_logo_url?: string | null
          calendar_mode?: string
          child_cloned_voice_id?: string | null
          child_voice_consent_at?: string | null
          child_voice_consent_by?: string | null
          child_voice_intro_at?: string | null
          child_voice_mode?: string
          child_voice_sample_paths?: Json
          child_voice_samples?: Json
          created_at?: string
          created_by?: string | null
          daily_reminders_enabled?: boolean
          deleted_at?: string | null
          drive_inbox_folder_id?: string | null
          drive_processed_folder_id?: string | null
          energy_settings?: Json
          family_id: string
          feature_flags?: Json
          heartbeat_interval_minutes?: number
          heartbeat_ran_at?: string | null
          id?: string
          is_deleted?: boolean
          is_heartbeat_paused?: boolean
          kid_bear_presence?: string
          kid_exit_hold_seconds_phone?: number
          kid_exit_hold_seconds_tablet?: number
          kid_focus_lock?: boolean
          kid_locale?: string | null
          kid_night_latest_wake?: string | null
          kid_night_paused_at?: string | null
          kid_night_quick_concepts?: string[]
          kid_night_released_at?: string | null
          kid_night_released_by?: string | null
          kid_night_started_at?: string | null
          kid_parent_button_enabled?: boolean
          kid_parent_button_icon?: string | null
          kid_parent_button_text?: string | null
          kid_streak_enabled?: boolean
          kid_streak_state?: Json
          kid_view_routine_display?: string
          kid_view_theme_switcher?: boolean
          kid_view_timers_disabled?: boolean
          kid_view_upcoming_count?: number | null
          kid_view_veto_enabled?: boolean
          kid_view_voice_enabled?: boolean
          live_day_override_date?: string | null
          live_day_override_set_at?: string | null
          metadata?: Json
          night_mode_enabled?: boolean
          night_mode_type?: string
          nightly_hr_watchdog_enabled?: boolean
          parent_talk_audio_requires_tap?: boolean
          parent_talk_bear_requires_tap?: boolean
          proactive_prep_enabled?: boolean
          proactive_prep_lead_days?: number
          region_code?: string
          reminder_sms_days_before?: number
          reminder_web_days_before?: number
          system_output_language?: string
          talk_theme_set_id?: string | null
          template_auto_update_approval?: string
          template_auto_update_last_run_on?: string | null
          template_auto_update_mode?: string
          timezone?: string
          updated_at?: string
          updated_by?: string | null
          voice_auto_announce?: boolean
          voice_child_talker?: boolean
          voice_child_voice_id?: string
          voice_tap_to_speak?: boolean
          wake_up_time?: string
          wallet_fish_low_water_mark?: number
        }
        Update: {
          afterglow_factor?: number
          afterglow_learned_for?: string | null
          ai_autofill_enabled?: boolean
          ai_paused_until?: string | null
          apple_health_token?: string | null
          apple_health_token_set_at?: string | null
          auto_holiday_day_type?: string
          autolog_enabled?: boolean
          autolog_idle_close_seconds?: number
          autolog_voice_default?: boolean
          backfill_threshold_months?: number
          bear_unread_at?: string | null
          brain_rules?: Json
          brand_logo_url?: string | null
          calendar_mode?: string
          child_cloned_voice_id?: string | null
          child_voice_consent_at?: string | null
          child_voice_consent_by?: string | null
          child_voice_intro_at?: string | null
          child_voice_mode?: string
          child_voice_sample_paths?: Json
          child_voice_samples?: Json
          created_at?: string
          created_by?: string | null
          daily_reminders_enabled?: boolean
          deleted_at?: string | null
          drive_inbox_folder_id?: string | null
          drive_processed_folder_id?: string | null
          energy_settings?: Json
          family_id?: string
          feature_flags?: Json
          heartbeat_interval_minutes?: number
          heartbeat_ran_at?: string | null
          id?: string
          is_deleted?: boolean
          is_heartbeat_paused?: boolean
          kid_bear_presence?: string
          kid_exit_hold_seconds_phone?: number
          kid_exit_hold_seconds_tablet?: number
          kid_focus_lock?: boolean
          kid_locale?: string | null
          kid_night_latest_wake?: string | null
          kid_night_paused_at?: string | null
          kid_night_quick_concepts?: string[]
          kid_night_released_at?: string | null
          kid_night_released_by?: string | null
          kid_night_started_at?: string | null
          kid_parent_button_enabled?: boolean
          kid_parent_button_icon?: string | null
          kid_parent_button_text?: string | null
          kid_streak_enabled?: boolean
          kid_streak_state?: Json
          kid_view_routine_display?: string
          kid_view_theme_switcher?: boolean
          kid_view_timers_disabled?: boolean
          kid_view_upcoming_count?: number | null
          kid_view_veto_enabled?: boolean
          kid_view_voice_enabled?: boolean
          live_day_override_date?: string | null
          live_day_override_set_at?: string | null
          metadata?: Json
          night_mode_enabled?: boolean
          night_mode_type?: string
          nightly_hr_watchdog_enabled?: boolean
          parent_talk_audio_requires_tap?: boolean
          parent_talk_bear_requires_tap?: boolean
          proactive_prep_enabled?: boolean
          proactive_prep_lead_days?: number
          region_code?: string
          reminder_sms_days_before?: number
          reminder_web_days_before?: number
          system_output_language?: string
          talk_theme_set_id?: string | null
          template_auto_update_approval?: string
          template_auto_update_last_run_on?: string | null
          template_auto_update_mode?: string
          timezone?: string
          updated_at?: string
          updated_by?: string | null
          voice_auto_announce?: boolean
          voice_child_talker?: boolean
          voice_child_voice_id?: string
          voice_tap_to_speak?: boolean
          wake_up_time?: string
          wallet_fish_low_water_mark?: number
        }
        Relationships: [
          {
            foreignKeyName: "family_settings_talk_theme_set_id_fkey"
            columns: ["talk_theme_set_id"]
            isOneToOne: false
            referencedRelation: "symbol_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      family_tag_settings: {
        Row: {
          cover_symbol_asset_id: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          display_label: string | null
          family_id: string
          id: string
          is_deleted: boolean
          kid_cover_mode: string
          kid_cover_path: string | null
          kid_label: string | null
          kid_visible: boolean
          lucide_icon: string | null
          tag_name: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          cover_symbol_asset_id?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          display_label?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          kid_cover_mode?: string
          kid_cover_path?: string | null
          kid_label?: string | null
          kid_visible?: boolean
          lucide_icon?: string | null
          tag_name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          cover_symbol_asset_id?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          display_label?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          kid_cover_mode?: string
          kid_cover_path?: string | null
          kid_label?: string | null
          kid_visible?: boolean
          lucide_icon?: string | null
          tag_name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "family_tag_settings_cover_symbol_asset_id_fkey"
            columns: ["cover_symbol_asset_id"]
            isOneToOne: false
            referencedRelation: "symbol_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_page_revisions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          snapshot: Json
          source: string
          summary: Json
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          snapshot: Json
          source?: string
          summary?: Json
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          snapshot?: Json
          source?: string
          summary?: Json
        }
        Relationships: []
      }
      focus_phrase_links: {
        Row: {
          concept_key: string
          created_at: string
          family_id: string
          hidden: boolean
          id: string
          phrase_key: string
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          concept_key: string
          created_at?: string
          family_id: string
          hidden?: boolean
          id?: string
          phrase_key: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          concept_key?: string
          created_at?: string
          family_id?: string
          hidden?: boolean
          id?: string
          phrase_key?: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "focus_phrase_links_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
      guide_drip_subscriptions: {
        Row: {
          consent_at: string
          created_at: string
          email: string
          guide_slug: string
          id: string
          last_error: string | null
          locale: string
          source_url: string | null
          step_1_sent_at: string | null
          step_2_sent_at: string | null
          step_3_sent_at: string | null
          step_4_sent_at: string | null
          subscribed_at: string
          unsubscribe_token: string
          unsubscribed_at: string | null
          updated_at: string
        }
        Insert: {
          consent_at?: string
          created_at?: string
          email: string
          guide_slug: string
          id?: string
          last_error?: string | null
          locale?: string
          source_url?: string | null
          step_1_sent_at?: string | null
          step_2_sent_at?: string | null
          step_3_sent_at?: string | null
          step_4_sent_at?: string | null
          subscribed_at?: string
          unsubscribe_token?: string
          unsubscribed_at?: string | null
          updated_at?: string
        }
        Update: {
          consent_at?: string
          created_at?: string
          email?: string
          guide_slug?: string
          id?: string
          last_error?: string | null
          locale?: string
          source_url?: string | null
          step_1_sent_at?: string | null
          step_2_sent_at?: string | null
          step_3_sent_at?: string | null
          step_4_sent_at?: string | null
          subscribed_at?: string
          unsubscribe_token?: string
          unsubscribed_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      health_metric_types: {
        Row: {
          category: string | null
          created_at: string
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
      kid_focus_state: {
        Row: {
          command_at: string | null
          command_open: boolean
          command_sequence: number
          family_id: string
          observed_at: string | null
          observed_open: boolean
          observed_sequence: number
        }
        Insert: {
          command_at?: string | null
          command_open?: boolean
          command_sequence?: number
          family_id: string
          observed_at?: string | null
          observed_open?: boolean
          observed_sequence?: number
        }
        Update: {
          command_at?: string | null
          command_open?: boolean
          command_sequence?: number
          family_id?: string
          observed_at?: string | null
          observed_open?: boolean
          observed_sequence?: number
        }
        Relationships: [
          {
            foreignKeyName: "kid_focus_state_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: true
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      kid_ui_nudges: {
        Row: {
          acknowledged_at: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
      lead_downloads: {
        Row: {
          consent_at: string
          created_at: string
          email: string
          email_error: string | null
          email_sent_at: string | null
          id: string
          lead_magnet: string
          locale: string
          source_url: string | null
          submit_count: number
          updated_at: string
        }
        Insert: {
          consent_at?: string
          created_at?: string
          email: string
          email_error?: string | null
          email_sent_at?: string | null
          id?: string
          lead_magnet?: string
          locale?: string
          source_url?: string | null
          submit_count?: number
          updated_at?: string
        }
        Update: {
          consent_at?: string
          created_at?: string
          email?: string
          email_error?: string | null
          email_sent_at?: string | null
          id?: string
          lead_magnet?: string
          locale?: string
          source_url?: string | null
          submit_count?: number
          updated_at?: string
        }
        Relationships: []
      }
      life_events: {
        Row: {
          child_id: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
          family_id: string
          id: string
          is_archived: boolean
          is_deleted: boolean
          log_date: string
          notes: string | null
          planned_day_item_id: string | null
          tag_key: string
          unit: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          amount?: number | null
          created_at?: string
          created_by: string
          deleted_at?: string | null
          family_id: string
          id?: string
          is_archived?: boolean
          is_deleted?: boolean
          log_date: string
          notes?: string | null
          planned_day_item_id?: string | null
          tag_key: string
          unit?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount?: number | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          family_id?: string
          id?: string
          is_archived?: boolean
          is_deleted?: boolean
          log_date?: string
          notes?: string | null
          planned_day_item_id?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
          family_id: string
          grams_per_pack: number | null
          id: string
          is_active: boolean
          is_custom: boolean
          is_deleted: boolean
          label: string
          ml_per_serving: number | null
          tag_key: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          default_unit?: string | null
          deleted_at?: string | null
          family_id: string
          grams_per_pack?: number | null
          id?: string
          is_active?: boolean
          is_custom?: boolean
          is_deleted?: boolean
          label: string
          ml_per_serving?: number | null
          tag_key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          default_unit?: string | null
          deleted_at?: string | null
          family_id?: string
          grams_per_pack?: number | null
          id?: string
          is_active?: boolean
          is_custom?: boolean
          is_deleted?: boolean
          label?: string
          ml_per_serving?: number | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
          display_name: string | null
          family_id: string
          id: string
          is_deleted: boolean
          phone_e164: string
          phone_e164_bidx: string | null
          phone_e164_enc: string | null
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
          deleted_at?: string | null
          display_name?: string | null
          family_id: string
          id?: string
          is_deleted?: boolean
          phone_e164: string
          phone_e164_bidx?: string | null
          phone_e164_enc?: string | null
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
          deleted_at?: string | null
          display_name?: string | null
          family_id?: string
          id?: string
          is_deleted?: boolean
          phone_e164?: string
          phone_e164_bidx?: string | null
          phone_e164_enc?: string | null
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
          after_battery: string | null
          afterglow_override: string | null
          afterglow_tendency: string | null
          ai_rationale: string | null
          child_vetoed_at: string | null
          cognitive_load: number | null
          completed_at: string | null
          completed_by: string | null
          concept_key: string | null
          created_at: string
          day_segment: string
          deleted_at: string | null
          deletion_reason: string | null
          end_time: string | null
          energy_delta: number | null
          energy_step_v2: string | null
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
          saved_routine_id: string | null
          source: string
          start_feel: string | null
          start_time: string | null
          start_time_is_fixed: boolean
          symbol: string | null
          template_id: string | null
          updated_at: string
        }
        Insert: {
          activity_concept_id?: string | null
          after_battery?: string | null
          afterglow_override?: string | null
          afterglow_tendency?: string | null
          ai_rationale?: string | null
          child_vetoed_at?: string | null
          cognitive_load?: number | null
          completed_at?: string | null
          completed_by?: string | null
          concept_key?: string | null
          created_at?: string
          day_segment?: string
          deleted_at?: string | null
          deletion_reason?: string | null
          end_time?: string | null
          energy_delta?: number | null
          energy_step_v2?: string | null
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
          saved_routine_id?: string | null
          source?: string
          start_feel?: string | null
          start_time?: string | null
          start_time_is_fixed?: boolean
          symbol?: string | null
          template_id?: string | null
          updated_at?: string
        }
        Update: {
          activity_concept_id?: string | null
          after_battery?: string | null
          afterglow_override?: string | null
          afterglow_tendency?: string | null
          ai_rationale?: string | null
          child_vetoed_at?: string | null
          cognitive_load?: number | null
          completed_at?: string | null
          completed_by?: string | null
          concept_key?: string | null
          created_at?: string
          day_segment?: string
          deleted_at?: string | null
          deletion_reason?: string | null
          end_time?: string | null
          energy_delta?: number | null
          energy_step_v2?: string | null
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
          saved_routine_id?: string | null
          source?: string
          start_feel?: string | null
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
            foreignKeyName: "planned_day_items_saved_routine_id_fkey"
            columns: ["saved_routine_id"]
            isOneToOne: false
            referencedRelation: "saved_routines"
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
          deleted_at: string | null
          energy_manual_level: number | null
          energy_manual_set_at: string | null
          family_id: string
          flow_revision: number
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
          deleted_at?: string | null
          energy_manual_level?: number | null
          energy_manual_set_at?: string | null
          family_id: string
          flow_revision?: number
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
          deleted_at?: string | null
          energy_manual_level?: number | null
          energy_manual_set_at?: string | null
          family_id?: string
          flow_revision?: number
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
      privacy_protected_terms: {
        Row: {
          created_at: string
          created_by: string | null
          family_id: string
          id: string
          source: string
          term: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          family_id: string
          id?: string
          source?: string
          term: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          family_id?: string
          id?: string
          source?: string
          term?: string
        }
        Relationships: [
          {
            foreignKeyName: "privacy_protected_terms_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      privacy_shield_daily: {
        Row: {
          blocked: number
          contacts: number
          day: string
          documents: number
          family_id: string
          last_request_at: string | null
          names: number
          requests: number
        }
        Insert: {
          blocked?: number
          contacts?: number
          day: string
          documents?: number
          family_id: string
          last_request_at?: string | null
          names?: number
          requests?: number
        }
        Update: {
          blocked?: number
          contacts?: number
          day?: string
          documents?: number
          family_id?: string
          last_request_at?: string | null
          names?: number
          requests?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          active_family_id: string | null
          avatar_url: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          display_name: string | null
          family_id: string | null
          id: string
          is_deleted: boolean
          locale: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          active_family_id?: string | null
          avatar_url?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          display_name?: string | null
          family_id?: string | null
          id: string
          is_deleted?: boolean
          locale?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active_family_id?: string | null
          avatar_url?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          display_name?: string | null
          family_id?: string | null
          id?: string
          is_deleted?: boolean
          locale?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_active_family_id_fkey"
            columns: ["active_family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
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
          deleted_at: string | null
          estimated_duration_minutes: number | null
          family_id: string
          id: string
          label: string
          min_duration_seconds: number
          position: number
          saved_routine_id: string
          source_locale: string
          symbol: string
        }
        Insert: {
          concept_key: string
          created_at?: string
          day_segment?: string
          deleted_at?: string | null
          estimated_duration_minutes?: number | null
          family_id: string
          id?: string
          label: string
          min_duration_seconds?: number
          position?: number
          saved_routine_id: string
          source_locale?: string
          symbol?: string
        }
        Update: {
          concept_key?: string
          created_at?: string
          day_segment?: string
          deleted_at?: string | null
          estimated_duration_minutes?: number | null
          family_id?: string
          id?: string
          label?: string
          min_duration_seconds?: number
          position?: number
          saved_routine_id?: string
          source_locale?: string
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
          deleted_at: string | null
          family_id: string
          id: string
          is_archived: boolean
          is_deleted: boolean
          name: string
          routine_color: string
          source_locale: string
          symbol: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          family_id: string
          id?: string
          is_archived?: boolean
          is_deleted?: boolean
          name: string
          routine_color?: string
          source_locale?: string
          symbol?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          family_id?: string
          id?: string
          is_archived?: boolean
          is_deleted?: boolean
          name?: string
          routine_color?: string
          source_locale?: string
          symbol?: string
          updated_at?: string
        }
        Relationships: []
      }
      science_cards: {
        Row: {
          body_md: string | null
          citation_page: string | null
          citation_quote: string | null
          citation_url: string | null
          created_at: string
          headline: string
          id: string
          image_path: string | null
          sort_order: number
          source_page_index: number | null
          study_id: string
          updated_at: string
          visual_idea: string | null
        }
        Insert: {
          body_md?: string | null
          citation_page?: string | null
          citation_quote?: string | null
          citation_url?: string | null
          created_at?: string
          headline: string
          id?: string
          image_path?: string | null
          sort_order?: number
          source_page_index?: number | null
          study_id: string
          updated_at?: string
          visual_idea?: string | null
        }
        Update: {
          body_md?: string | null
          citation_page?: string | null
          citation_quote?: string | null
          citation_url?: string | null
          created_at?: string
          headline?: string
          id?: string
          image_path?: string | null
          sort_order?: number
          source_page_index?: number | null
          study_id?: string
          updated_at?: string
          visual_idea?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "science_cards_study_id_fkey"
            columns: ["study_id"]
            isOneToOne: false
            referencedRelation: "science_studies"
            referencedColumns: ["id"]
          },
        ]
      }
      science_claim_terms: {
        Row: {
          claim_id: string
          created_at: string
          role: string
          strength: number
          term_id: string
        }
        Insert: {
          claim_id: string
          created_at?: string
          role: string
          strength?: number
          term_id: string
        }
        Update: {
          claim_id?: string
          created_at?: string
          role?: string
          strength?: number
          term_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "science_claim_terms_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "science_claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "science_claim_terms_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "science_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      science_claims: {
        Row: {
          char_len: number
          confidence: number
          created_at: string
          gloss_de: string | null
          gloss_en: string | null
          id: string
          job_id: string | null
          kind: Database["public"]["Enums"]["science_term_kind"] | null
          label_de: string | null
          label_en: string | null
          model_id: string | null
          page_index: number
          quote: string
          quote_end: number
          quote_hash: string
          quote_start: number
          review_status: string
          scope: string | null
          study_id: string
          updated_at: string
        }
        Insert: {
          char_len: number
          confidence?: number
          created_at?: string
          gloss_de?: string | null
          gloss_en?: string | null
          id?: string
          job_id?: string | null
          kind?: Database["public"]["Enums"]["science_term_kind"] | null
          label_de?: string | null
          label_en?: string | null
          model_id?: string | null
          page_index: number
          quote: string
          quote_end: number
          quote_hash: string
          quote_start: number
          review_status?: string
          scope?: string | null
          study_id: string
          updated_at?: string
        }
        Update: {
          char_len?: number
          confidence?: number
          created_at?: string
          gloss_de?: string | null
          gloss_en?: string | null
          id?: string
          job_id?: string | null
          kind?: Database["public"]["Enums"]["science_term_kind"] | null
          label_de?: string | null
          label_en?: string | null
          model_id?: string | null
          page_index?: number
          quote?: string
          quote_end?: number
          quote_hash?: string
          quote_start?: number
          review_status?: string
          scope?: string | null
          study_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "science_claims_study_id_fkey"
            columns: ["study_id"]
            isOneToOne: false
            referencedRelation: "science_studies"
            referencedColumns: ["id"]
          },
        ]
      }
      science_derivations: {
        Row: {
          created_at: string
          id: string
          image_path: string | null
          science_text: string | null
          solution_text: string | null
          sort_order: number
          study_id: string
          title: string
          updated_at: string
          visual_idea: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          image_path?: string | null
          science_text?: string | null
          solution_text?: string | null
          sort_order?: number
          study_id: string
          title: string
          updated_at?: string
          visual_idea?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          image_path?: string | null
          science_text?: string | null
          solution_text?: string | null
          sort_order?: number
          study_id?: string
          title?: string
          updated_at?: string
          visual_idea?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "science_derivations_study_id_fkey"
            columns: ["study_id"]
            isOneToOne: false
            referencedRelation: "science_studies"
            referencedColumns: ["id"]
          },
        ]
      }
      science_image_themes: {
        Row: {
          created_at: string
          description: string
          id: string
          is_archived: boolean
          label: string
          prompt_style: string
          slug: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string
          id?: string
          is_archived?: boolean
          label: string
          prompt_style: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          is_archived?: boolean
          label?: string
          prompt_style?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      science_meta_articles: {
        Row: {
          body_md: string
          created_at: string
          created_by: string | null
          id: string
          locale: string
          published_at: string | null
          slug: string
          status: string
          subtitle: string | null
          supersedes_id: string | null
          title: string
          updated_at: string
          version: number
        }
        Insert: {
          body_md?: string
          created_at?: string
          created_by?: string | null
          id?: string
          locale?: string
          published_at?: string | null
          slug: string
          status?: string
          subtitle?: string | null
          supersedes_id?: string | null
          title: string
          updated_at?: string
          version?: number
        }
        Update: {
          body_md?: string
          created_at?: string
          created_by?: string | null
          id?: string
          locale?: string
          published_at?: string | null
          slug?: string
          status?: string
          subtitle?: string | null
          supersedes_id?: string | null
          title?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "science_meta_articles_supersedes_id_fkey"
            columns: ["supersedes_id"]
            isOneToOne: false
            referencedRelation: "science_meta_articles"
            referencedColumns: ["id"]
          },
        ]
      }
      science_mining_jobs: {
        Row: {
          candidates_dropped: number
          candidates_found: number
          claims_kept: number
          created_at: string
          cursor_page: number
          diagnostics: Json
          drop_reasons: Json
          finished_at: string | null
          id: string
          last_error: string | null
          model_id: string | null
          page_count: number
          pages_skipped: number
          pass: string
          prompt_version: number | null
          started_at: string | null
          status: string
          study_id: string
          updated_at: string
        }
        Insert: {
          candidates_dropped?: number
          candidates_found?: number
          claims_kept?: number
          created_at?: string
          cursor_page?: number
          diagnostics?: Json
          drop_reasons?: Json
          finished_at?: string | null
          id?: string
          last_error?: string | null
          model_id?: string | null
          page_count?: number
          pages_skipped?: number
          pass?: string
          prompt_version?: number | null
          started_at?: string | null
          status?: string
          study_id: string
          updated_at?: string
        }
        Update: {
          candidates_dropped?: number
          candidates_found?: number
          claims_kept?: number
          created_at?: string
          cursor_page?: number
          diagnostics?: Json
          drop_reasons?: Json
          finished_at?: string | null
          id?: string
          last_error?: string | null
          model_id?: string | null
          page_count?: number
          pages_skipped?: number
          pass?: string
          prompt_version?: number | null
          started_at?: string | null
          status?: string
          study_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "science_mining_jobs_study_id_fkey"
            columns: ["study_id"]
            isOneToOne: false
            referencedRelation: "science_studies"
            referencedColumns: ["id"]
          },
        ]
      }
      science_studies: {
        Row: {
          authors: string | null
          categories: string[]
          cover_image_path: string | null
          created_at: string
          doi_url: string | null
          id: string
          impact_rank: number | null
          journal: string | null
          locale: string
          primary_category: string
          problem_tags: string[]
          slug: string
          sort_order: number
          status: string
          study_type: string | null
          title: string
          tldr: string | null
          updated_at: string
          why_title: string | null
          year: number | null
        }
        Insert: {
          authors?: string | null
          categories?: string[]
          cover_image_path?: string | null
          created_at?: string
          doi_url?: string | null
          id?: string
          impact_rank?: number | null
          journal?: string | null
          locale?: string
          primary_category?: string
          problem_tags?: string[]
          slug: string
          sort_order?: number
          status?: string
          study_type?: string | null
          title: string
          tldr?: string | null
          updated_at?: string
          why_title?: string | null
          year?: number | null
        }
        Update: {
          authors?: string | null
          categories?: string[]
          cover_image_path?: string | null
          created_at?: string
          doi_url?: string | null
          id?: string
          impact_rank?: number | null
          journal?: string | null
          locale?: string
          primary_category?: string
          problem_tags?: string[]
          slug?: string
          sort_order?: number
          status?: string
          study_type?: string | null
          title?: string
          tldr?: string | null
          updated_at?: string
          why_title?: string | null
          year?: number | null
        }
        Relationships: []
      }
      science_study_pages: {
        Row: {
          char_count: number
          column_count: number | null
          content: string
          created_at: string
          crossing_share: number | null
          dropped_noise_share: number | null
          id: string
          layout_confidence: number | null
          layout_coverage: number | null
          layout_warnings: Json
          needs_review: boolean
          page_class: string
          page_index: number
          page_label: string
          source: string
          study_id: string
          updated_at: string
        }
        Insert: {
          char_count?: number
          column_count?: number | null
          content?: string
          created_at?: string
          crossing_share?: number | null
          dropped_noise_share?: number | null
          id?: string
          layout_confidence?: number | null
          layout_coverage?: number | null
          layout_warnings?: Json
          needs_review?: boolean
          page_class?: string
          page_index: number
          page_label: string
          source?: string
          study_id: string
          updated_at?: string
        }
        Update: {
          char_count?: number
          column_count?: number | null
          content?: string
          created_at?: string
          crossing_share?: number | null
          dropped_noise_share?: number | null
          id?: string
          layout_confidence?: number | null
          layout_coverage?: number | null
          layout_warnings?: Json
          needs_review?: boolean
          page_class?: string
          page_index?: number
          page_label?: string
          source?: string
          study_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "science_study_pages_study_id_fkey"
            columns: ["study_id"]
            isOneToOne: false
            referencedRelation: "science_studies"
            referencedColumns: ["id"]
          },
        ]
      }
      science_study_terms: {
        Row: {
          card_id: string | null
          created_at: string
          note_de: string | null
          note_en: string | null
          page_index: number | null
          relation: string
          strength: number
          study_id: string
          term_id: string
          updated_at: string
        }
        Insert: {
          card_id?: string | null
          created_at?: string
          note_de?: string | null
          note_en?: string | null
          page_index?: number | null
          relation: string
          strength?: number
          study_id: string
          term_id: string
          updated_at?: string
        }
        Update: {
          card_id?: string | null
          created_at?: string
          note_de?: string | null
          note_en?: string | null
          page_index?: number | null
          relation?: string
          strength?: number
          study_id?: string
          term_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "science_study_terms_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "science_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "science_study_terms_study_id_fkey"
            columns: ["study_id"]
            isOneToOne: false
            referencedRelation: "science_studies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "science_study_terms_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "science_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      science_symptom_affinity: {
        Row: {
          lift: number
          refreshed_at: string
          shared_mechanisms: number
          symptom_a: string
          symptom_b: string
        }
        Insert: {
          lift?: number
          refreshed_at?: string
          shared_mechanisms?: number
          symptom_a: string
          symptom_b: string
        }
        Update: {
          lift?: number
          refreshed_at?: string
          shared_mechanisms?: number
          symptom_a?: string
          symptom_b?: string
        }
        Relationships: [
          {
            foreignKeyName: "science_symptom_affinity_symptom_a_fkey"
            columns: ["symptom_a"]
            isOneToOne: false
            referencedRelation: "science_terms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "science_symptom_affinity_symptom_b_fkey"
            columns: ["symptom_b"]
            isOneToOne: false
            referencedRelation: "science_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      science_term_links: {
        Row: {
          claim_id: string | null
          confidence: number
          created_at: string
          from_term_id: string
          id: string
          origin: string
          relation: string
          review_status: string
          to_term_id: string
          weight: number
        }
        Insert: {
          claim_id?: string | null
          confidence?: number
          created_at?: string
          from_term_id: string
          id?: string
          origin?: string
          relation: string
          review_status?: string
          to_term_id: string
          weight?: number
        }
        Update: {
          claim_id?: string | null
          confidence?: number
          created_at?: string
          from_term_id?: string
          id?: string
          origin?: string
          relation?: string
          review_status?: string
          to_term_id?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "science_term_links_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "science_claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "science_term_links_from_term_id_fkey"
            columns: ["from_term_id"]
            isOneToOne: false
            referencedRelation: "science_terms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "science_term_links_to_term_id_fkey"
            columns: ["to_term_id"]
            isOneToOne: false
            referencedRelation: "science_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      science_terms: {
        Row: {
          aliases: string[]
          created_at: string
          elija_feature_key: string | null
          embedding: string | null
          gloss_action_de: string | null
          gloss_action_en: string | null
          gloss_clinical_de: string | null
          gloss_clinical_en: string | null
          gloss_parent_de: string | null
          gloss_parent_en: string | null
          icon_key: string | null
          id: string
          is_archived: boolean
          kind: Database["public"]["Enums"]["science_term_kind"]
          label_de: string
          label_en: string
          label_issue: string | null
          label_status: string
          layer: number | null
          layer_conflict: boolean
          origin: string
          parent_id: string | null
          review_status: string
          slug: string
          sort_order: number
          summary_de: string | null
          summary_en: string | null
          updated_at: string
        }
        Insert: {
          aliases?: string[]
          created_at?: string
          elija_feature_key?: string | null
          embedding?: string | null
          gloss_action_de?: string | null
          gloss_action_en?: string | null
          gloss_clinical_de?: string | null
          gloss_clinical_en?: string | null
          gloss_parent_de?: string | null
          gloss_parent_en?: string | null
          icon_key?: string | null
          id?: string
          is_archived?: boolean
          kind: Database["public"]["Enums"]["science_term_kind"]
          label_de: string
          label_en: string
          label_issue?: string | null
          label_status?: string
          layer?: number | null
          layer_conflict?: boolean
          origin?: string
          parent_id?: string | null
          review_status?: string
          slug: string
          sort_order?: number
          summary_de?: string | null
          summary_en?: string | null
          updated_at?: string
        }
        Update: {
          aliases?: string[]
          created_at?: string
          elija_feature_key?: string | null
          embedding?: string | null
          gloss_action_de?: string | null
          gloss_action_en?: string | null
          gloss_clinical_de?: string | null
          gloss_clinical_en?: string | null
          gloss_parent_de?: string | null
          gloss_parent_en?: string | null
          icon_key?: string | null
          id?: string
          is_archived?: boolean
          kind?: Database["public"]["Enums"]["science_term_kind"]
          label_de?: string
          label_en?: string
          label_issue?: string | null
          label_status?: string
          layer?: number | null
          layer_conflict?: boolean
          origin?: string
          parent_id?: string | null
          review_status?: string
          slug?: string
          sort_order?: number
          summary_de?: string | null
          summary_en?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "science_terms_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "science_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      sleep_circadian_signals_daily: {
        Row: {
          alert_kind: string | null
          computed_at: string
          created_at: string
          day_date: string
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
          faded_at: string | null
          family_id: string
          id: string
          intensity: number
          is_deleted: boolean
          metadata: Json
          slug: string | null
          source: string
          started_at: string
          tag: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          faded_at?: string | null
          family_id: string
          id?: string
          intensity?: number
          is_deleted?: boolean
          metadata?: Json
          slug?: string | null
          source?: string
          started_at?: string
          tag: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          faded_at?: string | null
          family_id?: string
          id?: string
          intensity?: number
          is_deleted?: boolean
          metadata?: Json
          slug?: string | null
          source?: string
          started_at?: string
          tag?: string
          updated_at?: string
        }
        Relationships: []
      }
      stripe_events: {
        Row: {
          created_at: string
          event_type: string
          family_id: string | null
          handled: boolean
          handler_note: string | null
          id: string
          payload: Json
          processed_at: string | null
          stripe_event_id: string
        }
        Insert: {
          created_at?: string
          event_type: string
          family_id?: string | null
          handled?: boolean
          handler_note?: string | null
          id?: string
          payload?: Json
          processed_at?: string | null
          stripe_event_id: string
        }
        Update: {
          created_at?: string
          event_type?: string
          family_id?: string | null
          handled?: boolean
          handler_note?: string | null
          id?: string
          payload?: Json
          processed_at?: string | null
          stripe_event_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stripe_events_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      suggested_activity_queue: {
        Row: {
          acted_at: string | null
          activity_concept_id: string | null
          bridge_from_interest: string | null
          confidence: number | null
          created_at: string
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
      support_messages: {
        Row: {
          author_email: string | null
          author_user_id: string | null
          body: string
          created_at: string
          direction: string
          email_message_id: string | null
          has_attachments: boolean
          id: string
          recipient_email: string | null
          thread_id: string
        }
        Insert: {
          author_email?: string | null
          author_user_id?: string | null
          body: string
          created_at?: string
          direction: string
          email_message_id?: string | null
          has_attachments?: boolean
          id?: string
          recipient_email?: string | null
          thread_id: string
        }
        Update: {
          author_email?: string | null
          author_user_id?: string | null
          body?: string
          created_at?: string
          direction?: string
          email_message_id?: string | null
          has_attachments?: boolean
          id?: string
          recipient_email?: string | null
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "support_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      support_threads: {
        Row: {
          created_at: string
          deleted_at: string | null
          founder_seen_at: string | null
          from_email: string
          from_name: string | null
          id: string
          is_spam: boolean
          last_message_at: string
          locale: string
          source: string
          spam_score: number
          status: string
          subject: string
          submitter_ip_hash: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          founder_seen_at?: string | null
          from_email: string
          from_name?: string | null
          id?: string
          is_spam?: boolean
          last_message_at?: string
          locale?: string
          source?: string
          spam_score?: number
          status?: string
          subject?: string
          submitter_ip_hash?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          founder_seen_at?: string | null
          from_email?: string
          from_name?: string | null
          id?: string
          is_spam?: boolean
          last_message_at?: string
          locale?: string
          source?: string
          spam_score?: number
          status?: string
          subject?: string
          submitter_ip_hash?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      symbol_assets: {
        Row: {
          activity_concept_id: string
          alt_text: string
          content_type: Database["public"]["Enums"]["symbol_content_type"]
          created_at: string
          created_by: string | null
          deleted_at: string | null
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
          content_type?: Database["public"]["Enums"]["symbol_content_type"]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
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
          content_type?: Database["public"]["Enums"]["symbol_content_type"]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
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
      symbol_batch_jobs: {
        Row: {
          admin_snapshot: Json
          concept_ids: string[]
          created_at: string
          created_by: string
          current_concept_id: string | null
          done_ids: string[]
          error: string | null
          failed: Json
          family_id: string
          id: string
          lease_until: string | null
          model_key: string
          price_fish: number
          set_id: string
          status: string
          talk_payload: Json | null
          updated_at: string
        }
        Insert: {
          admin_snapshot?: Json
          concept_ids?: string[]
          created_at?: string
          created_by: string
          current_concept_id?: string | null
          done_ids?: string[]
          error?: string | null
          failed?: Json
          family_id: string
          id?: string
          lease_until?: string | null
          model_key: string
          price_fish?: number
          set_id: string
          status?: string
          talk_payload?: Json | null
          updated_at?: string
        }
        Update: {
          admin_snapshot?: Json
          concept_ids?: string[]
          created_at?: string
          created_by?: string
          current_concept_id?: string | null
          done_ids?: string[]
          error?: string | null
          failed?: Json
          family_id?: string
          id?: string
          lease_until?: string | null
          model_key?: string
          price_fish?: number
          set_id?: string
          status?: string
          talk_payload?: Json | null
          updated_at?: string
        }
        Relationships: []
      }
      symbol_set_reports: {
        Row: {
          created_at: string
          id: string
          reason: string
          reporter_family_id: string
          reporter_user_id: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          symbol_set_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          reason: string
          reporter_family_id: string
          reporter_user_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          symbol_set_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          reason?: string
          reporter_family_id?: string
          reporter_user_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          symbol_set_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "symbol_set_reports_reporter_family_id_fkey"
            columns: ["reporter_family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "symbol_set_reports_symbol_set_id_fkey"
            columns: ["symbol_set_id"]
            isOneToOne: false
            referencedRelation: "symbol_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      symbol_sets: {
        Row: {
          content_type: Database["public"]["Enums"]["symbol_content_type"]
          created_at: string
          created_by: string | null
          deleted_at: string | null
          description: string | null
          design_prompt: string | null
          design_type: Database["public"]["Enums"]["symbol_render_style"]
          family_id: string
          flag_count: number
          hard_constraints: string | null
          id: string
          installed_at: string | null
          is_deleted: boolean
          is_system: boolean
          license_notes: string | null
          moderation_state: string
          name: string
          origin_set_id: string | null
          origin_visibility:
            | Database["public"]["Enums"]["symbol_set_visibility"]
            | null
          published_at: string | null
          updated_at: string
          updated_by: string | null
          visibility: Database["public"]["Enums"]["symbol_set_visibility"]
        }
        Insert: {
          content_type?: Database["public"]["Enums"]["symbol_content_type"]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description?: string | null
          design_prompt?: string | null
          design_type?: Database["public"]["Enums"]["symbol_render_style"]
          family_id: string
          flag_count?: number
          hard_constraints?: string | null
          id?: string
          installed_at?: string | null
          is_deleted?: boolean
          is_system?: boolean
          license_notes?: string | null
          moderation_state?: string
          name: string
          origin_set_id?: string | null
          origin_visibility?:
            | Database["public"]["Enums"]["symbol_set_visibility"]
            | null
          published_at?: string | null
          updated_at?: string
          updated_by?: string | null
          visibility?: Database["public"]["Enums"]["symbol_set_visibility"]
        }
        Update: {
          content_type?: Database["public"]["Enums"]["symbol_content_type"]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description?: string | null
          design_prompt?: string | null
          design_type?: Database["public"]["Enums"]["symbol_render_style"]
          family_id?: string
          flag_count?: number
          hard_constraints?: string | null
          id?: string
          installed_at?: string | null
          is_deleted?: boolean
          is_system?: boolean
          license_notes?: string | null
          moderation_state?: string
          name?: string
          origin_set_id?: string | null
          origin_visibility?:
            | Database["public"]["Enums"]["symbol_set_visibility"]
            | null
          published_at?: string | null
          updated_at?: string
          updated_by?: string | null
          visibility?: Database["public"]["Enums"]["symbol_set_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "symbol_sets_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "symbol_sets_origin_set_id_fkey"
            columns: ["origin_set_id"]
            isOneToOne: false
            referencedRelation: "symbol_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      tag_registry: {
        Row: {
          created_at: string
          display_label: string | null
          kid_cover_mode: string
          kid_cover_path: string | null
          kid_label: string | null
          kid_visible: boolean
          lucide_icon: string | null
          tag_name: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          display_label?: string | null
          kid_cover_mode?: string
          kid_cover_path?: string | null
          kid_label?: string | null
          kid_visible?: boolean
          lucide_icon?: string | null
          tag_name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          display_label?: string | null
          kid_cover_mode?: string
          kid_cover_path?: string | null
          kid_label?: string | null
          kid_visible?: boolean
          lucide_icon?: string | null
          tag_name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      talk_custom_phrases: {
        Row: {
          area_id: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          family_id: string | null
          id: string
          is_deleted: boolean
          is_draft: boolean
          night_available: boolean
          nutrition_tag_key: string | null
          phrase_key: string
          source_locale: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          area_id: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          family_id?: string | null
          id?: string
          is_deleted?: boolean
          is_draft?: boolean
          night_available?: boolean
          nutrition_tag_key?: string | null
          phrase_key: string
          source_locale?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          area_id?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          family_id?: string | null
          id?: string
          is_deleted?: boolean
          is_draft?: boolean
          night_available?: boolean
          nutrition_tag_key?: string | null
          phrase_key?: string
          source_locale?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talk_custom_phrases_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      talk_phrase_wordings: {
        Row: {
          created_at: string
          created_by: string | null
          family_id: string | null
          id: string
          is_active: boolean
          locale: string
          phrase_id: string
          text: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          family_id?: string | null
          id?: string
          is_active?: boolean
          locale: string
          phrase_id: string
          text: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          family_id?: string | null
          id?: string
          is_active?: boolean
          locale?: string
          phrase_id?: string
          text?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "talk_phrase_wordings_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      talk_slot_prefs: {
        Row: {
          compact_tiles: boolean | null
          created_at: string
          created_by: string | null
          energy_points: number | null
          family_id: string | null
          id: string
          is_hidden: boolean
          night_available: boolean | null
          slot_key: string
          sort_index: number | null
          tile_labels: Json
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          compact_tiles?: boolean | null
          created_at?: string
          created_by?: string | null
          energy_points?: number | null
          family_id?: string | null
          id?: string
          is_hidden?: boolean
          night_available?: boolean | null
          slot_key: string
          sort_index?: number | null
          tile_labels?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          compact_tiles?: boolean | null
          created_at?: string
          created_by?: string | null
          energy_points?: number | null
          family_id?: string | null
          id?: string
          is_hidden?: boolean
          night_available?: boolean | null
          slot_key?: string
          sort_index?: number | null
          tile_labels?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talk_slot_prefs_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      talk_symbol_assets: {
        Row: {
          alt_text: string
          created_at: string
          created_by: string | null
          family_id: string | null
          id: string
          is_deleted: boolean
          metadata: Json
          storage_path: string
          symbol_key: string
          symbol_set_id: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          alt_text: string
          created_at?: string
          created_by?: string | null
          family_id?: string | null
          id?: string
          is_deleted?: boolean
          metadata?: Json
          storage_path: string
          symbol_key: string
          symbol_set_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          alt_text?: string
          created_at?: string
          created_by?: string | null
          family_id?: string | null
          id?: string
          is_deleted?: boolean
          metadata?: Json
          storage_path?: string
          symbol_key?: string
          symbol_set_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "talk_symbol_assets_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talk_symbol_assets_symbol_set_id_fkey"
            columns: ["symbol_set_id"]
            isOneToOne: false
            referencedRelation: "symbol_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      template_auto_updates: {
        Row: {
          added: Json
          created_at: string
          days_seen: number
          demo_example: Json | null
          family_id: string
          id: string
          mode: string
          moved: Json
          proposal: Json | null
          removed: Json
          reverted_at: string | null
          reverted_by: string | null
          seen_at: string | null
          status: string
          template_id: string
        }
        Insert: {
          added?: Json
          created_at?: string
          days_seen?: number
          demo_example?: Json | null
          family_id: string
          id?: string
          mode: string
          moved?: Json
          proposal?: Json | null
          removed?: Json
          reverted_at?: string | null
          reverted_by?: string | null
          seen_at?: string | null
          status?: string
          template_id: string
        }
        Update: {
          added?: Json
          created_at?: string
          days_seen?: number
          demo_example?: Json | null
          family_id?: string
          id?: string
          mode?: string
          moved?: Json
          proposal?: Json | null
          removed?: Json
          reverted_at?: string | null
          reverted_by?: string | null
          seen_at?: string | null
          status?: string
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_auto_updates_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "day_templates"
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
      voice_clips: {
        Row: {
          concept_id: string | null
          created_at: string
          family_id: string
          id: string
          last_used_at: string | null
          locale: string
          phrase_key: string
          speaker: string
          spoken_text: string
          storage_path: string
          voice_id: string
        }
        Insert: {
          concept_id?: string | null
          created_at?: string
          family_id: string
          id?: string
          last_used_at?: string | null
          locale: string
          phrase_key: string
          speaker: string
          spoken_text: string
          storage_path: string
          voice_id: string
        }
        Update: {
          concept_id?: string | null
          created_at?: string
          family_id?: string
          id?: string
          last_used_at?: string | null
          locale?: string
          phrase_key?: string
          speaker?: string
          spoken_text?: string
          storage_path?: string
          voice_id?: string
        }
        Relationships: []
      }
      voice_events: {
        Row: {
          author_user_id: string | null
          client_event_id: string | null
          created_at: string
          device_id: string
          device_label: string | null
          family_id: string
          id: string
          item_id: string | null
          kind: string
          occurred_at: string
          origin: string | null
          outcome: string
          reason: string | null
          source: string | null
          targets: string[] | null
          text: string | null
          trigger: string | null
          view: string
        }
        Insert: {
          author_user_id?: string | null
          client_event_id?: string | null
          created_at?: string
          device_id: string
          device_label?: string | null
          family_id: string
          id?: string
          item_id?: string | null
          kind: string
          occurred_at?: string
          origin?: string | null
          outcome: string
          reason?: string | null
          source?: string | null
          targets?: string[] | null
          text?: string | null
          trigger?: string | null
          view?: string
        }
        Update: {
          author_user_id?: string | null
          client_event_id?: string | null
          created_at?: string
          device_id?: string
          device_label?: string | null
          family_id?: string
          id?: string
          item_id?: string | null
          kind?: string
          occurred_at?: string
          origin?: string | null
          outcome?: string
          reason?: string | null
          source?: string | null
          targets?: string[] | null
          text?: string | null
          trigger?: string | null
          view?: string
        }
        Relationships: []
      }
      wallet_ledger: {
        Row: {
          billing_sku: string | null
          cents_delta: number
          created_at: string
          created_by: string | null
          deleted_at: string | null
          family_id: string
          fish_delta: number
          id: string
          kind: string
          metadata: Json
          module_slug: string | null
          pot: string
          run_id: string | null
          stripe_payment_intent_id: string | null
        }
        Insert: {
          billing_sku?: string | null
          cents_delta: number
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          family_id: string
          fish_delta: number
          id?: string
          kind: string
          metadata?: Json
          module_slug?: string | null
          pot?: string
          run_id?: string | null
          stripe_payment_intent_id?: string | null
        }
        Update: {
          billing_sku?: string | null
          cents_delta?: number
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          family_id?: string
          fish_delta?: number
          id?: string
          kind?: string
          metadata?: Json
          module_slug?: string | null
          pot?: string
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
          deleted_at: string | null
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
          deleted_at?: string | null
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
          deleted_at?: string | null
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
      wish_promises: {
        Row: {
          change_kind: string | null
          changed_at: string | null
          concept_id: string | null
          created_at: string
          created_by: string | null
          dismissed_at: string | null
          family_id: string
          id: string
          kind: string
          label: string
          message_id: string | null
          pause_reason: string | null
          paused_at: string | null
          planned_item_id: string | null
          replacement_concept_id: string | null
          replacement_label: string | null
          started_at: string
          status: string
          target_at: string | null
          target_date: string | null
          target_time: string | null
          timeless: boolean
          updated_at: string
        }
        Insert: {
          change_kind?: string | null
          changed_at?: string | null
          concept_id?: string | null
          created_at?: string
          created_by?: string | null
          dismissed_at?: string | null
          family_id: string
          id?: string
          kind: string
          label: string
          message_id?: string | null
          pause_reason?: string | null
          paused_at?: string | null
          planned_item_id?: string | null
          replacement_concept_id?: string | null
          replacement_label?: string | null
          started_at?: string
          status?: string
          target_at?: string | null
          target_date?: string | null
          target_time?: string | null
          timeless?: boolean
          updated_at?: string
        }
        Update: {
          change_kind?: string | null
          changed_at?: string | null
          concept_id?: string | null
          created_at?: string
          created_by?: string | null
          dismissed_at?: string | null
          family_id?: string
          id?: string
          kind?: string
          label?: string
          message_id?: string | null
          pause_reason?: string | null
          paused_at?: string | null
          planned_item_id?: string | null
          replacement_concept_id?: string | null
          replacement_label?: string | null
          started_at?: string
          status?: string
          target_at?: string | null
          target_date?: string | null
          target_time?: string | null
          timeless?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wish_promises_family_id_fkey"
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
          extra_fish: number | null
          family_id: string | null
          fish_balance: number | null
          last_ledger_at: string | null
          monthly_fish: number | null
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
      _cms_record_asset: {
        Args: { p_new: string; p_old: string; p_target: string }
        Returns: undefined
      }
      _wake_agent_event: {
        Args: { p_event_type: string; p_family_id: string; p_payload: Json }
        Returns: undefined
      }
      agent_goal_rollup: {
        Args: {
          _duration_ms?: number
          _error?: string
          _goal_ids: string[]
          _outcome: string
          _status: string
          _summary: string
          _warnings?: Json
        }
        Returns: number
      }
      analytics_prune: { Args: { _max_age_days?: number }; Returns: Json }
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
      bump_privacy_shield: {
        Args: {
          p_blocked: number
          p_contacts: number
          p_day: string
          p_documents: number
          p_family_id: string
          p_names: number
        }
        Returns: undefined
      }
      can_manage_family: { Args: { _family_id: string }; Returns: boolean }
      can_read_symbol_set: { Args: { _set_id: string }; Returns: boolean }
      can_read_symbol_storage_path: {
        Args: { _path: string }
        Returns: boolean
      }
      check_telemetry_retention: {
        Args: { _max_age_days?: number; _max_rows?: number }
        Returns: Json
      }
      claim_demo_sandbox_reset: {
        Args: { p_lease_seconds?: number }
        Returns: boolean
      }
      claim_studio_symbol_batch_step: {
        Args: { p_job_id: string; p_lease_seconds: number }
        Returns: string
      }
      claim_symbol_batch_step: {
        Args: { p_job_id: string; p_lease_seconds: number }
        Returns: string
      }
      claim_talk_voice_retake: {
        Args: { _family: string; _founder: boolean; _text: string }
        Returns: boolean
      }
      close_out_activity_biometrics: { Args: never; Returns: number }
      cms_gallery_backfill_media_ids: { Args: never; Returns: number }
      cms_gallery_replace_image: {
        Args: { p_media_id: string; p_new_path: string; p_page_slug: string }
        Returns: Json
      }
      command_kid_focus: {
        Args: { p_family_id: string; p_open: boolean }
        Returns: {
          command_at: string | null
          command_open: boolean
          command_sequence: number
          family_id: string
          observed_at: string | null
          observed_open: boolean
          observed_sequence: number
        }[]
        SetofOptions: {
          from: "*"
          to: "kid_focus_state"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      day_flow_apply_child_veto: {
        Args: {
          p_actor_user_id: string
          p_category_tag?: string
          p_child_name?: string
          p_chosen_concept_id: string
          p_elapsed_seconds?: number
          p_family_id: string
          p_idempotency_key: string
          p_occurred_at?: string
          p_refusal_text?: string
          p_vetoed_item_id: string
          p_wish_text?: string
        }
        Returns: Json
      }
      day_flow_apply_item_command: {
        Args: {
          p_actor_user_id: string
          p_command: string
          p_family_id: string
          p_idempotency_key: string
          p_item_id: string
          p_occurred_at?: string
        }
        Returns: Json
      }
      day_flow_delay_current_activity: {
        Args: {
          p_actor_user_id: string
          p_family_id: string
          p_idempotency_key: string
          p_item_id: string
          p_occurred_at?: string
        }
        Returns: Json
      }
      day_flow_insert_child_regulation: {
        Args: {
          p_active_item_id: string
          p_actor_user_id: string
          p_category_tag?: string
          p_child_name?: string
          p_chosen_concept_id: string
          p_family_id: string
          p_idempotency_key: string
          p_notification_text?: string
          p_occurred_at?: string
        }
        Returns: Json
      }
      day_flow_normalize_order: {
        Args: {
          p_actor_user_id: string
          p_event_type?: string
          p_family_id: string
          p_idempotency_key: string
          p_item_id?: string
          p_occurred_at?: string
          p_payload?: Json
          p_planned_day_id: string
        }
        Returns: Json
      }
      demo_master_roll_curated_day: {
        Args: { p_anchor: string }
        Returns: Json
      }
      demo_sandbox_invariants: { Args: { p_anchor: string }; Returns: Json }
      demo_sandbox_materialise_days: {
        Args: {
          p_anchor: string
          p_days_after?: number
          p_days_before?: number
        }
        Returns: Json
      }
      energy_two_axis_afterglow: {
        Args: { _battery: string; _feel: string }
        Returns: string
      }
      energy_two_axis_battery: { Args: { _step: string }; Returns: string }
      energy_two_axis_step: { Args: { _battery: string }; Returns: string }
      feature_page_apply_document: {
        Args: {
          p_actor: string
          p_document: Json
          p_source?: string
          p_summary?: Json
        }
        Returns: string
      }
      feature_page_prune_revisions: { Args: never; Returns: undefined }
      feature_page_restore_revision: {
        Args: { p_actor: string; p_revision_id: string }
        Returns: string
      }
      feature_page_snapshot: {
        Args: { p_actor: string; p_source?: string; p_summary?: Json }
        Returns: string
      }
      flatten_day_routines: {
        Args: { p_day_id: string; p_family_id: string }
        Returns: number
      }
      gdpr_cancel_erasure: {
        Args: { _actor?: string; _family_id: string }
        Returns: number
      }
      gdpr_family_tables: {
        Args: never
        Returns: {
          table_name: string
        }[]
      }
      gdpr_purge_expired_families: {
        Args: { _grace_days?: number }
        Returns: Json
      }
      gdpr_schedule_erasure: {
        Args: { _actor?: string; _family_id: string; _reason?: string }
        Returns: string
      }
      gdpr_soft_delete_family: {
        Args: { _actor?: string; _family_id: string }
        Returns: number
      }
      has_role: {
        Args: {
          _family_id: string
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      insert_flat_saved_routine: {
        Args: {
          p_actor: string
          p_before_id: string
          p_day_id: string
          p_family_id: string
          p_index: number
          p_routine_id: string
        }
        Returns: Json
      }
      is_family_member: { Args: { _family_id: string }; Returns: boolean }
      is_family_super_admin: { Args: { _family_id: string }; Returns: boolean }
      is_feature_enabled: {
        Args: { _family_id: string; _feature_key: string }
        Returns: boolean
      }
      is_operational_family: { Args: { _family_id: string }; Returns: boolean }
      is_protected_family: { Args: { _family_id: string }; Returns: boolean }
      is_public_demo_family: { Args: { _family_id: string }; Returns: boolean }
      kid_streak_complete: {
        Args: {
          p_actor_user_id: string
          p_family_id: string
          p_item_id: string
          p_key: string
        }
        Returns: Json
      }
      kid_streak_resolve: {
        Args: {
          p_actor_user_id: string
          p_family_id: string
          p_incident_id: string
          p_undo: boolean
        }
        Returns: Json
      }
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
      observe_kid_focus: {
        Args: { p_family_id: string; p_open: boolean; p_sequence: number }
        Returns: {
          command_at: string | null
          command_open: boolean
          command_sequence: number
          family_id: string
          observed_at: string | null
          observed_open: boolean
          observed_sequence: number
        }[]
        SetofOptions: {
          from: "*"
          to: "kid_focus_state"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      operational_family_ids: { Args: never; Returns: string[] }
      pii_backfill_parent_phones: { Args: { _key: string }; Returns: number }
      pii_bidx: { Args: { _key: string; _plain: string }; Returns: string }
      pii_decrypt: { Args: { _cipher: string; _key: string }; Returns: string }
      pii_encrypt: { Args: { _key: string; _plain: string }; Returns: string }
      pii_get_clinical_notes: {
        Args: { _document_id: string; _key: string }
        Returns: string
      }
      pii_get_emergency_contact: {
        Args: { _key: string; _profile_id: string }
        Returns: string
      }
      pii_get_parent_phone: {
        Args: { _key: string; _link_id: string }
        Returns: string
      }
      pii_set_clinical_notes: {
        Args: { _document_id: string; _key: string; _value: string }
        Returns: undefined
      }
      pii_set_emergency_contact: {
        Args: { _key: string; _profile_id: string; _value: string }
        Returns: undefined
      }
      pii_set_parent_phone: {
        Args: { _key: string; _link_id: string; _phone: string }
        Returns: undefined
      }
      prune_agent_telemetry:
        | {
            Args: { _batch?: number; _rca_days?: number; _run_days?: number }
            Returns: Json
          }
        | {
            Args: {
              _batch?: number
              _failed_run_days?: number
              _rca_days?: number
              _run_days?: number
            }
            Returns: Json
          }
      prune_infra_logs: {
        Args: { _batch?: number; _cron_days?: number; _net_days?: number }
        Returns: Json
      }
      prune_roomba_tick: {
        Args: {
          _batch?: number
          _cron_days?: number
          _failed_run_days?: number
          _net_days?: number
          _rca_days?: number
          _run_days?: number
        }
        Returns: Json
      }
      public_activity_catalog: { Args: never; Returns: Json }
      public_catalog_asset_path: {
        Args: { _asset_id: string }
        Returns: string
      }
      purge_health_raw: { Args: never; Returns: number }
      reap_synthetic_families: {
        Args: {
          _budget_seconds?: number
          _max_families?: number
          _older_than_hours?: number
        }
        Returns: Json
      }
      recalculate_symbol_set_content_type: {
        Args: { _set_id: string }
        Returns: Database["public"]["Enums"]["symbol_content_type"]
      }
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
      restore_demo_learning_example: {
        Args: { p_anchor: string }
        Returns: undefined
      }
      restore_demo_template_update_example: {
        Args: { p_anchor: string }
        Returns: string
      }
      rollover_stale_planned_items: {
        Args: { p_cutoff_date: string; p_family_id: string }
        Returns: number
      }
      rollup_health_daily: { Args: never; Returns: number }
      rollup_health_minute: { Args: never; Returns: number }
      run_watchdog_canary_sql: { Args: never; Returns: undefined }
      save_talk_studio: {
        Args: {
          _actor: string
          _area: string
          _energy: number
          _label: string
          _locale: string
          _night: boolean
          _owner: string
          _phrase_key: string
          _publish: boolean
          _slot: string
          _text: string
        }
        Returns: undefined
      }
      science_import_document: { Args: { p_doc: Json }; Returns: Json }
      science_import_terms: {
        Args: { p_study_id: string; p_terms: Json }
        Returns: number
      }
      science_purge_study: {
        Args: { p_execute?: boolean; p_scope?: string; p_study_id: string }
        Returns: Json
      }
      science_refresh_symptom_affinity: { Args: never; Returns: number }
      science_replace_pages: {
        Args: { p_pages: Json; p_study_id: string }
        Returns: number
      }
      science_tabula_rasa: {
        Args: { p_drop_duplicates?: boolean; p_execute?: boolean }
        Returns: Json
      }
      set_demo_template_update_state: {
        Args: { p_action: string; p_id: string }
        Returns: boolean
      }
      sweep_agent_goal_alerts: {
        Args: { _max_open_per_goal?: number; _stale_hours?: number }
        Returns: Json
      }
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
      talk_symbol_upsert: {
        Args: {
          _actor: string
          _alt_text: string
          _family_id: string
          _metadata: Json
          _storage_path: string
          _symbol_key: string
          _symbol_set_id?: string
        }
        Returns: undefined
      }
      wake_symbol_batch: { Args: { p_job_id: string }; Returns: undefined }
      wallet_set_monthly: {
        Args: {
          p_family_id: string
          p_key: string
          p_reason?: string
          p_target: number
        }
        Returns: number
      }
      wallet_spend: {
        Args: {
          p_family_id: string
          p_fish: number
          p_metadata?: Json
          p_module_slug: string
        }
        Returns: Json
      }
    }
    Enums: {
      agent_rca_action:
        | "retry_now"
        | "disable_goal"
        | "escalate_to_po"
        | "no_action"
      app_role: "admin" | "caregiver" | "viewer"
      science_term_kind:
        | "symptom"
        | "cause"
        | "recommendation"
        | "mechanism"
        | "feature"
      symbol_content_type: "ai_based" | "personal_photo" | "mixed"
      symbol_render_style: "vector" | "photo"
      symbol_set_visibility: "official" | "community" | "private"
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
      agent_rca_action: [
        "retry_now",
        "disable_goal",
        "escalate_to_po",
        "no_action",
      ],
      app_role: ["admin", "caregiver", "viewer"],
      science_term_kind: [
        "symptom",
        "cause",
        "recommendation",
        "mechanism",
        "feature",
      ],
      symbol_content_type: ["ai_based", "personal_photo", "mixed"],
      symbol_render_style: ["vector", "photo"],
      symbol_set_visibility: ["official", "community", "private"],
    },
  },
} as const
