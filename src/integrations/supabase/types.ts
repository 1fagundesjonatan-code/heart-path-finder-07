export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      acquisition_channels: {
        Row: {
          code: string;
          created_at: string;
          id: number;
          is_active: boolean;
          is_paid: boolean;
          name: string;
          sort_order: number;
          updated_at: string;
          utm_aliases: string[];
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          id?: never;
          is_active?: boolean;
          is_paid?: boolean;
          name: string;
          sort_order?: number;
          updated_at?: string;
          utm_aliases?: string[];
        };
        Update: {
          code?: string;
          created_at?: string;
          id?: never;
          is_active?: boolean;
          is_paid?: boolean;
          name?: string;
          sort_order?: number;
          updated_at?: string;
          utm_aliases?: string[];
        };
        Relationships: [];
      };
      ai_agent_versions: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: number;
          identity: NonNullable<Json>;
          knowledge_enabled: boolean;
          label: string | null;
          max_output_tokens: number;
          model: string;
          persona: string;
          published_at: string | null;
          published_by: string | null;
          status: string;
          type_guides: NonNullable<Json>;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: never;
          identity?: NonNullable<Json>;
          knowledge_enabled?: boolean;
          label?: string | null;
          max_output_tokens?: number;
          model: string;
          persona: string;
          published_at?: string | null;
          published_by?: string | null;
          status?: string;
          type_guides?: NonNullable<Json>;
          updated_at?: string;
          version: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: never;
          identity?: NonNullable<Json>;
          knowledge_enabled?: boolean;
          label?: string | null;
          max_output_tokens?: number;
          model?: string;
          persona?: string;
          published_at?: string | null;
          published_by?: string | null;
          status?: string;
          type_guides?: NonNullable<Json>;
          updated_at?: string;
          version?: number;
        };
        Relationships: [];
      };
      ai_conversations: {
        Row: {
          agent_version_id: number;
          channel: string;
          created_at: string;
          id: string;
          last_message_at: string;
          simulated_type: number | null;
          title: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          agent_version_id: number;
          channel: string;
          created_at?: string;
          id?: string;
          last_message_at?: string;
          simulated_type?: number | null;
          title?: string | null;
          user_id: string;
        };
        Update: {
          agent_version_id?: number;
          channel?: string;
          created_at?: string;
          id?: string;
          last_message_at?: string;
          simulated_type?: number | null;
          title?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_conversations_agent_version_id_fkey";
            columns: ["agent_version_id"];
            isOneToOne: false;
            referencedRelation: "ai_agent_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_knowledge_chunks: {
        Row: {
          chunk_index: number;
          content: string;
          document_id: string;
          embedding: string;
          id: number;
        };
        ComputedFields: never;
        Insert: {
          chunk_index: number;
          content: string;
          document_id: string;
          embedding: string;
          id?: never;
        };
        Update: {
          chunk_index?: number;
          content?: string;
          document_id?: string;
          embedding?: string;
          id?: never;
        };
        Relationships: [
          {
            foreignKeyName: "ai_knowledge_chunks_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "ai_knowledge_documents";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_knowledge_documents: {
        Row: {
          char_count: number | null;
          chunk_count: number | null;
          created_at: string;
          created_by: string | null;
          enabled: boolean;
          error_message: string | null;
          extracted_text: string | null;
          id: string;
          mime_type: string | null;
          size_bytes: number | null;
          source_text: string | null;
          source_type: string;
          stage: string | null;
          status: string;
          storage_path: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          char_count?: number | null;
          chunk_count?: number | null;
          created_at?: string;
          created_by?: string | null;
          enabled?: boolean;
          error_message?: string | null;
          extracted_text?: string | null;
          id?: string;
          mime_type?: string | null;
          size_bytes?: number | null;
          source_text?: string | null;
          source_type: string;
          stage?: string | null;
          status?: string;
          storage_path?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          char_count?: number | null;
          chunk_count?: number | null;
          created_at?: string;
          created_by?: string | null;
          enabled?: boolean;
          error_message?: string | null;
          extracted_text?: string | null;
          id?: string;
          mime_type?: string | null;
          size_bytes?: number | null;
          source_text?: string | null;
          source_type?: string;
          stage?: string | null;
          status?: string;
          storage_path?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      ai_messages: {
        Row: {
          conversation_id: string;
          created_at: string;
          id: string;
          parts: NonNullable<Json>;
          role: string;
          seq: number;
        };
        ComputedFields: never;
        Insert: {
          conversation_id: string;
          created_at?: string;
          id: string;
          parts: NonNullable<Json>;
          role: string;
          seq?: never;
        };
        Update: {
          conversation_id?: string;
          created_at?: string;
          id?: string;
          parts?: NonNullable<Json>;
          role?: string;
          seq?: never;
        };
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "ai_conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_usage: {
        Row: {
          agent_version_id: number | null;
          at: string;
          cached_input_tokens: number;
          conversation_id: string | null;
          crisis_detected: boolean;
          document_id: string | null;
          error_code: string | null;
          feature: string;
          id: number;
          input_tokens: number;
          latency_ms: number | null;
          model: string;
          output_tokens: number;
          status: string;
          user_id: string | null;
          whatsapp_conversation_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          agent_version_id?: number | null;
          at?: string;
          cached_input_tokens?: number;
          conversation_id?: string | null;
          crisis_detected?: boolean;
          document_id?: string | null;
          error_code?: string | null;
          feature: string;
          id?: never;
          input_tokens?: number;
          latency_ms?: number | null;
          model: string;
          output_tokens?: number;
          status: string;
          user_id?: string | null;
          whatsapp_conversation_id?: string | null;
        };
        Update: {
          agent_version_id?: number | null;
          at?: string;
          cached_input_tokens?: number;
          conversation_id?: string | null;
          crisis_detected?: boolean;
          document_id?: string | null;
          error_code?: string | null;
          feature?: string;
          id?: never;
          input_tokens?: number;
          latency_ms?: number | null;
          model?: string;
          output_tokens?: number;
          status?: string;
          user_id?: string | null;
          whatsapp_conversation_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ai_usage_agent_version_id_fkey";
            columns: ["agent_version_id"];
            isOneToOne: false;
            referencedRelation: "ai_agent_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ai_usage_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "ai_conversations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ai_usage_document_fk";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "ai_knowledge_documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ai_usage_whatsapp_conversation_id_fkey";
            columns: ["whatsapp_conversation_id"];
            isOneToOne: false;
            referencedRelation: "whatsapp_conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      assessment_results: {
        Row: {
          assessment_id: number;
          computed_at: string;
          id: number;
          primary_type: string;
          scores: NonNullable<Json>;
          scoring_version: string | null;
        };
        ComputedFields: never;
        Insert: {
          assessment_id: number;
          computed_at?: string;
          id?: never;
          primary_type: string;
          scores: NonNullable<Json>;
          scoring_version?: string | null;
        };
        Update: {
          assessment_id?: number;
          computed_at?: string;
          id?: never;
          primary_type?: string;
          scores?: NonNullable<Json>;
          scoring_version?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "assessment_results_assessment_id_fkey";
            columns: ["assessment_id"];
            isOneToOne: true;
            referencedRelation: "assessments";
            referencedColumns: ["id"];
          },
        ];
      };
      assessment_submit_log: {
        Row: {
          created_at: string;
          id: number;
          ip_hash: string | null;
          phone_hash: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          ip_hash?: string | null;
          phone_hash: string;
        };
        Update: {
          created_at?: string;
          id?: never;
          ip_hash?: string | null;
          phone_hash?: string;
        };
        Relationships: [];
      };
      assessments: {
        Row: {
          anonymous_id: string | null;
          answered_count: number;
          answers: Json | null;
          attempt_ref: string | null;
          completed_at: string | null;
          contact_id: number | null;
          created_at: string;
          id: number;
          instrument: string;
          started_at: string;
          status: string;
          submitted_phone_hash: string | null;
          updated_at: string;
          user_id: string | null;
          verified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          anonymous_id?: string | null;
          answered_count?: number;
          answers?: Json | null;
          attempt_ref?: string | null;
          completed_at?: string | null;
          contact_id?: number | null;
          created_at?: string;
          id?: never;
          instrument: string;
          started_at?: string;
          status?: string;
          submitted_phone_hash?: string | null;
          updated_at?: string;
          user_id?: string | null;
          verified_at?: string | null;
        };
        Update: {
          anonymous_id?: string | null;
          answered_count?: number;
          answers?: Json | null;
          attempt_ref?: string | null;
          completed_at?: string | null;
          contact_id?: number | null;
          created_at?: string;
          id?: never;
          instrument?: string;
          started_at?: string;
          status?: string;
          submitted_phone_hash?: string | null;
          updated_at?: string;
          user_id?: string | null;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "assessments_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "crm_contacts";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_log: {
        Row: {
          action: string;
          actor_id: string | null;
          at: string;
          diff: Json | null;
          entity_id: string | null;
          entity_table: string;
          id: number;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          at?: string;
          diff?: Json | null;
          entity_id?: string | null;
          entity_table: string;
          id?: never;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          at?: string;
          diff?: Json | null;
          entity_id?: string | null;
          entity_table?: string;
          id?: never;
        };
        Relationships: [];
      };
      campaigns: {
        Row: {
          channel_id: number;
          created_at: string;
          ends_on: string | null;
          id: number;
          name: string;
          starts_on: string | null;
          status: string;
          updated_at: string;
          utm_campaign: string | null;
        };
        ComputedFields: never;
        Insert: {
          channel_id: number;
          created_at?: string;
          ends_on?: string | null;
          id?: never;
          name: string;
          starts_on?: string | null;
          status?: string;
          updated_at?: string;
          utm_campaign?: string | null;
        };
        Update: {
          channel_id?: number;
          created_at?: string;
          ends_on?: string | null;
          id?: never;
          name?: string;
          starts_on?: string | null;
          status?: string;
          updated_at?: string;
          utm_campaign?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "campaigns_channel_id_fkey";
            columns: ["channel_id"];
            isOneToOne: false;
            referencedRelation: "acquisition_channels";
            referencedColumns: ["id"];
          },
        ];
      };
      consent_revocation_tokens: {
        Row: {
          consent_types: Database["public"]["Enums"]["consent_type"][];
          contact_id: number;
          created_at: string;
          expires_at: string;
          id: number;
          token_hash: string;
          used_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          consent_types: Database["public"]["Enums"]["consent_type"][];
          contact_id: number;
          created_at?: string;
          expires_at: string;
          id?: never;
          token_hash: string;
          used_at?: string | null;
        };
        Update: {
          consent_types?: Database["public"]["Enums"]["consent_type"][];
          contact_id?: number;
          created_at?: string;
          expires_at?: string;
          id?: never;
          token_hash?: string;
          used_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "consent_revocation_tokens_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "crm_contacts";
            referencedColumns: ["id"];
          },
        ];
      };
      consents: {
        Row: {
          attempt_ref: string | null;
          consent_type: Database["public"]["Enums"]["consent_type"];
          contact_id: number;
          created_at: string;
          document_version: string;
          granted: boolean;
          id: number;
          source: string | null;
          verification_method: string | null;
          verified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempt_ref?: string | null;
          consent_type: Database["public"]["Enums"]["consent_type"];
          contact_id: number;
          created_at?: string;
          document_version: string;
          granted: boolean;
          id?: never;
          source?: string | null;
          verification_method?: string | null;
          verified_at?: string | null;
        };
        Update: {
          attempt_ref?: string | null;
          consent_type?: Database["public"]["Enums"]["consent_type"];
          contact_id?: number;
          created_at?: string;
          document_version?: string;
          granted?: boolean;
          id?: never;
          source?: string | null;
          verification_method?: string | null;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "consents_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "crm_contacts";
            referencedColumns: ["id"];
          },
        ];
      };
      crm_contact_tags: {
        Row: {
          contact_id: number;
          created_at: string;
          created_by: string | null;
          tag_id: number;
        };
        ComputedFields: never;
        Insert: {
          contact_id: number;
          created_at?: string;
          created_by?: string | null;
          tag_id: number;
        };
        Update: {
          contact_id?: number;
          created_at?: string;
          created_by?: string | null;
          tag_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "crm_contact_tags_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "crm_contacts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_contact_tags_tag_id_fkey";
            columns: ["tag_id"];
            isOneToOne: false;
            referencedRelation: "tags";
            referencedColumns: ["id"];
          },
        ];
      };
      crm_contacts: {
        Row: {
          created_at: string;
          email: string | null;
          first_campaign_id: number | null;
          first_channel_id: number | null;
          first_landing_page_id: number | null;
          first_touch_at: string | null;
          first_utm_campaign: string | null;
          first_utm_content: string | null;
          first_utm_medium: string | null;
          first_utm_source: string | null;
          first_utm_term: string | null;
          full_name: string | null;
          id: number;
          last_campaign_id: number | null;
          last_channel_id: number | null;
          last_interaction_at: string | null;
          last_landing_page_id: number | null;
          last_touch_at: string | null;
          last_utm_campaign: string | null;
          last_utm_content: string | null;
          last_utm_medium: string | null;
          last_utm_source: string | null;
          last_utm_term: string | null;
          notes: string | null;
          phone: string | null;
          stage: Database["public"]["Enums"]["crm_stage"];
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email?: string | null;
          first_campaign_id?: number | null;
          first_channel_id?: number | null;
          first_landing_page_id?: number | null;
          first_touch_at?: string | null;
          first_utm_campaign?: string | null;
          first_utm_content?: string | null;
          first_utm_medium?: string | null;
          first_utm_source?: string | null;
          first_utm_term?: string | null;
          full_name?: string | null;
          id?: never;
          last_campaign_id?: number | null;
          last_channel_id?: number | null;
          last_interaction_at?: string | null;
          last_landing_page_id?: number | null;
          last_touch_at?: string | null;
          last_utm_campaign?: string | null;
          last_utm_content?: string | null;
          last_utm_medium?: string | null;
          last_utm_source?: string | null;
          last_utm_term?: string | null;
          notes?: string | null;
          phone?: string | null;
          stage?: Database["public"]["Enums"]["crm_stage"];
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          first_campaign_id?: number | null;
          first_channel_id?: number | null;
          first_landing_page_id?: number | null;
          first_touch_at?: string | null;
          first_utm_campaign?: string | null;
          first_utm_content?: string | null;
          first_utm_medium?: string | null;
          first_utm_source?: string | null;
          first_utm_term?: string | null;
          full_name?: string | null;
          id?: never;
          last_campaign_id?: number | null;
          last_channel_id?: number | null;
          last_interaction_at?: string | null;
          last_landing_page_id?: number | null;
          last_touch_at?: string | null;
          last_utm_campaign?: string | null;
          last_utm_content?: string | null;
          last_utm_medium?: string | null;
          last_utm_source?: string | null;
          last_utm_term?: string | null;
          notes?: string | null;
          phone?: string | null;
          stage?: Database["public"]["Enums"]["crm_stage"];
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "crm_contacts_first_campaign_id_fkey";
            columns: ["first_campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_contacts_first_channel_id_fkey";
            columns: ["first_channel_id"];
            isOneToOne: false;
            referencedRelation: "acquisition_channels";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_contacts_first_landing_page_id_fkey";
            columns: ["first_landing_page_id"];
            isOneToOne: false;
            referencedRelation: "landing_pages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_contacts_last_campaign_id_fkey";
            columns: ["last_campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_contacts_last_channel_id_fkey";
            columns: ["last_channel_id"];
            isOneToOne: false;
            referencedRelation: "acquisition_channels";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_contacts_last_landing_page_id_fkey";
            columns: ["last_landing_page_id"];
            isOneToOne: false;
            referencedRelation: "landing_pages";
            referencedColumns: ["id"];
          },
        ];
      };
      crm_interactions: {
        Row: {
          author_id: string | null;
          channel: string | null;
          contact_id: number;
          content: string;
          created_at: string;
          id: number;
          interaction_type: string;
          occurred_at: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          channel?: string | null;
          contact_id: number;
          content: string;
          created_at?: string;
          id?: never;
          interaction_type: string;
          occurred_at?: string;
        };
        Update: {
          author_id?: string | null;
          channel?: string | null;
          contact_id?: number;
          content?: string;
          created_at?: string;
          id?: never;
          interaction_type?: string;
          occurred_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "crm_interactions_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "crm_contacts";
            referencedColumns: ["id"];
          },
        ];
      };
      crm_lead_events: {
        Row: {
          actor: string;
          actor_user_id: string | null;
          created_at: string;
          event_type: string;
          from_stage: Database["public"]["Enums"]["crm_lead_stage"] | null;
          id: number;
          lead_id: string;
          note: string | null;
          professional_id: string | null;
          to_stage: Database["public"]["Enums"]["crm_lead_stage"] | null;
        };
        ComputedFields: never;
        Insert: {
          actor: string;
          actor_user_id?: string | null;
          created_at?: string;
          event_type: string;
          from_stage?: Database["public"]["Enums"]["crm_lead_stage"] | null;
          id?: never;
          lead_id: string;
          note?: string | null;
          professional_id?: string | null;
          to_stage?: Database["public"]["Enums"]["crm_lead_stage"] | null;
        };
        Update: {
          actor?: string;
          actor_user_id?: string | null;
          created_at?: string;
          event_type?: string;
          from_stage?: Database["public"]["Enums"]["crm_lead_stage"] | null;
          id?: never;
          lead_id?: string;
          note?: string | null;
          professional_id?: string | null;
          to_stage?: Database["public"]["Enums"]["crm_lead_stage"] | null;
        };
        Relationships: [
          {
            foreignKeyName: "crm_lead_events_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "crm_leads";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_lead_events_professional_id_fkey";
            columns: ["professional_id"];
            isOneToOne: false;
            referencedRelation: "professionals";
            referencedColumns: ["user_id"];
          },
        ];
      };
      crm_leads: {
        Row: {
          agent_replying_since: string | null;
          assigned_professional_id: string | null;
          attention_reason: string | null;
          closed_at: string | null;
          closed_reason: string | null;
          created_at: string;
          desired_specialty: string | null;
          handed_off_at: string | null;
          id: string;
          needs_attention: boolean;
          qualification_summary: string | null;
          staff_last_read_at: string | null;
          stage: Database["public"]["Enums"]["crm_lead_stage"];
          stage_changed_at: string;
          updated_at: string;
          whatsapp_contact_id: string;
        };
        ComputedFields: never;
        Insert: {
          agent_replying_since?: string | null;
          assigned_professional_id?: string | null;
          attention_reason?: string | null;
          closed_at?: string | null;
          closed_reason?: string | null;
          created_at?: string;
          desired_specialty?: string | null;
          handed_off_at?: string | null;
          id?: string;
          needs_attention?: boolean;
          qualification_summary?: string | null;
          staff_last_read_at?: string | null;
          stage?: Database["public"]["Enums"]["crm_lead_stage"];
          stage_changed_at?: string;
          updated_at?: string;
          whatsapp_contact_id: string;
        };
        Update: {
          agent_replying_since?: string | null;
          assigned_professional_id?: string | null;
          attention_reason?: string | null;
          closed_at?: string | null;
          closed_reason?: string | null;
          created_at?: string;
          desired_specialty?: string | null;
          handed_off_at?: string | null;
          id?: string;
          needs_attention?: boolean;
          qualification_summary?: string | null;
          staff_last_read_at?: string | null;
          stage?: Database["public"]["Enums"]["crm_lead_stage"];
          stage_changed_at?: string;
          updated_at?: string;
          whatsapp_contact_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "crm_leads_assigned_professional_id_fkey";
            columns: ["assigned_professional_id"];
            isOneToOne: false;
            referencedRelation: "professionals";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "crm_leads_desired_specialty_fkey";
            columns: ["desired_specialty"];
            isOneToOne: false;
            referencedRelation: "specialties";
            referencedColumns: ["slug"];
          },
          {
            foreignKeyName: "crm_leads_whatsapp_contact_id_fkey";
            columns: ["whatsapp_contact_id"];
            isOneToOne: true;
            referencedRelation: "whatsapp_contacts";
            referencedColumns: ["id"];
          },
        ];
      };
      crm_stage_history: {
        Row: {
          changed_at: string;
          changed_by: string | null;
          contact_id: number;
          from_stage: Database["public"]["Enums"]["crm_stage"] | null;
          id: number;
          reason: string | null;
          to_stage: Database["public"]["Enums"]["crm_stage"];
        };
        ComputedFields: never;
        Insert: {
          changed_at?: string;
          changed_by?: string | null;
          contact_id: number;
          from_stage?: Database["public"]["Enums"]["crm_stage"] | null;
          id?: never;
          reason?: string | null;
          to_stage: Database["public"]["Enums"]["crm_stage"];
        };
        Update: {
          changed_at?: string;
          changed_by?: string | null;
          contact_id?: number;
          from_stage?: Database["public"]["Enums"]["crm_stage"] | null;
          id?: never;
          reason?: string | null;
          to_stage?: Database["public"]["Enums"]["crm_stage"];
        };
        Relationships: [
          {
            foreignKeyName: "crm_stage_history_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "crm_contacts";
            referencedColumns: ["id"];
          },
        ];
      };
      event_types: {
        Row: {
          created_at: string;
          dedupe_by_anonymous: boolean;
          description: string | null;
          funnel_order: number | null;
          funnel_stage: Database["public"]["Enums"]["crm_stage"] | null;
          is_active: boolean;
          name: string;
          touches_contact: boolean;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          dedupe_by_anonymous?: boolean;
          description?: string | null;
          funnel_order?: number | null;
          funnel_stage?: Database["public"]["Enums"]["crm_stage"] | null;
          is_active?: boolean;
          name: string;
          touches_contact?: boolean;
        };
        Update: {
          created_at?: string;
          dedupe_by_anonymous?: boolean;
          description?: string | null;
          funnel_order?: number | null;
          funnel_stage?: Database["public"]["Enums"]["crm_stage"] | null;
          is_active?: boolean;
          name?: string;
          touches_contact?: boolean;
        };
        Relationships: [];
      };
      events: {
        Row: {
          anonymous_id: string | null;
          campaign_id: number | null;
          channel_id: number | null;
          contact_id: number | null;
          event_name: string;
          id: number;
          landing_page_id: number | null;
          occurred_at: string;
          properties: NonNullable<Json>;
          session_id: string | null;
          user_id: string | null;
          utm_campaign: string | null;
          utm_content: string | null;
          utm_medium: string | null;
          utm_source: string | null;
          utm_term: string | null;
        };
        ComputedFields: never;
        Insert: {
          anonymous_id?: string | null;
          campaign_id?: number | null;
          channel_id?: number | null;
          contact_id?: number | null;
          event_name: string;
          id?: never;
          landing_page_id?: number | null;
          occurred_at?: string;
          properties?: NonNullable<Json>;
          session_id?: string | null;
          user_id?: string | null;
          utm_campaign?: string | null;
          utm_content?: string | null;
          utm_medium?: string | null;
          utm_source?: string | null;
          utm_term?: string | null;
        };
        Update: {
          anonymous_id?: string | null;
          campaign_id?: number | null;
          channel_id?: number | null;
          contact_id?: number | null;
          event_name?: string;
          id?: never;
          landing_page_id?: number | null;
          occurred_at?: string;
          properties?: NonNullable<Json>;
          session_id?: string | null;
          user_id?: string | null;
          utm_campaign?: string | null;
          utm_content?: string | null;
          utm_medium?: string | null;
          utm_source?: string | null;
          utm_term?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "events_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "events_channel_id_fkey";
            columns: ["channel_id"];
            isOneToOne: false;
            referencedRelation: "acquisition_channels";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "events_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "crm_contacts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "events_event_name_fkey";
            columns: ["event_name"];
            isOneToOne: false;
            referencedRelation: "event_types";
            referencedColumns: ["name"];
          },
          {
            foreignKeyName: "events_landing_page_id_fkey";
            columns: ["landing_page_id"];
            isOneToOne: false;
            referencedRelation: "landing_pages";
            referencedColumns: ["id"];
          },
        ];
      };
      landing_pages: {
        Row: {
          campaign_id: number | null;
          created_at: string;
          id: number;
          is_active: boolean;
          name: string;
          path: string | null;
          slug: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          campaign_id?: number | null;
          created_at?: string;
          id?: never;
          is_active?: boolean;
          name: string;
          path?: string | null;
          slug: string;
          updated_at?: string;
        };
        Update: {
          campaign_id?: number | null;
          created_at?: string;
          id?: never;
          is_active?: boolean;
          name?: string;
          path?: string | null;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "landing_pages_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
        ];
      };
      marketing_spend: {
        Row: {
          amount: number;
          campaign_id: number | null;
          channel_id: number;
          created_at: string;
          created_by: string | null;
          currency: string;
          id: number;
          notes: string | null;
          spend_date: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          campaign_id?: number | null;
          channel_id: number;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          id?: never;
          notes?: string | null;
          spend_date: string;
          updated_at?: string;
        };
        Update: {
          amount?: number;
          campaign_id?: number | null;
          channel_id?: number;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          id?: never;
          notes?: string | null;
          spend_date?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "marketing_spend_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "marketing_spend_channel_id_fkey";
            columns: ["channel_id"];
            isOneToOne: false;
            referencedRelation: "acquisition_channels";
            referencedColumns: ["id"];
          },
        ];
      };
      plans: {
        Row: {
          billing_interval: string;
          code: string;
          created_at: string;
          currency: string;
          description: string | null;
          id: number;
          is_active: boolean;
          limits: NonNullable<Json>;
          name: string;
          price: number;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          billing_interval: string;
          code: string;
          created_at?: string;
          currency?: string;
          description?: string | null;
          id?: never;
          is_active?: boolean;
          limits?: NonNullable<Json>;
          name: string;
          price: number;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          billing_interval?: string;
          code?: string;
          created_at?: string;
          currency?: string;
          description?: string | null;
          id?: never;
          is_active?: boolean;
          limits?: NonNullable<Json>;
          name?: string;
          price?: number;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      professional_availability: {
        Row: {
          end_time: string;
          id: number;
          professional_id: string;
          start_time: string;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          end_time: string;
          id?: never;
          professional_id: string;
          start_time: string;
          weekday: number;
        };
        Update: {
          end_time?: string;
          id?: never;
          professional_id?: string;
          start_time?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "professional_availability_professional_id_fkey";
            columns: ["professional_id"];
            isOneToOne: false;
            referencedRelation: "professionals";
            referencedColumns: ["user_id"];
          },
        ];
      };
      professional_specialties: {
        Row: {
          professional_id: string;
          specialty_id: string;
        };
        ComputedFields: never;
        Insert: {
          professional_id: string;
          specialty_id: string;
        };
        Update: {
          professional_id?: string;
          specialty_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "professional_specialties_professional_id_fkey";
            columns: ["professional_id"];
            isOneToOne: false;
            referencedRelation: "professionals";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "professional_specialties_specialty_id_fkey";
            columns: ["specialty_id"];
            isOneToOne: false;
            referencedRelation: "specialties";
            referencedColumns: ["id"];
          },
        ];
      };
      professionals: {
        Row: {
          bio: string | null;
          created_at: string;
          full_name: string;
          invite_accepted_at: string | null;
          invited_by: string | null;
          registry_council: string;
          registry_number: string;
          registry_state: string;
          updated_at: string;
          user_id: string;
          verification_note: string | null;
          verification_status: string;
          verified_at: string | null;
          verified_by: string | null;
          weekly_lead_capacity: number;
          whatsapp_phone: string | null;
        };
        ComputedFields: never;
        Insert: {
          bio?: string | null;
          created_at?: string;
          full_name: string;
          invite_accepted_at?: string | null;
          invited_by?: string | null;
          registry_council: string;
          registry_number: string;
          registry_state: string;
          updated_at?: string;
          user_id: string;
          verification_note?: string | null;
          verification_status?: string;
          verified_at?: string | null;
          verified_by?: string | null;
          weekly_lead_capacity?: number;
          whatsapp_phone?: string | null;
        };
        Update: {
          bio?: string | null;
          created_at?: string;
          full_name?: string;
          invite_accepted_at?: string | null;
          invited_by?: string | null;
          registry_council?: string;
          registry_number?: string;
          registry_state?: string;
          updated_at?: string;
          user_id?: string;
          verification_note?: string | null;
          verification_status?: string;
          verified_at?: string | null;
          verified_by?: string | null;
          weekly_lead_capacity?: number;
          whatsapp_phone?: string | null;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          created_at: string;
          full_name: string | null;
          id: string;
          locale: string;
          timezone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          created_at?: string;
          full_name?: string | null;
          id: string;
          locale?: string;
          timezone?: string;
          updated_at?: string;
        };
        Update: {
          avatar_url?: string | null;
          created_at?: string;
          full_name?: string | null;
          id?: string;
          locale?: string;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      specialties: {
        Row: {
          active: boolean;
          created_at: string;
          id: string;
          label: string;
          slug: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          created_at?: string;
          id?: string;
          label: string;
          slug: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          id?: string;
          label?: string;
          slug?: string;
        };
        Relationships: [];
      };
      tags: {
        Row: {
          color: string | null;
          created_at: string;
          id: number;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          color?: string | null;
          created_at?: string;
          id?: never;
          name: string;
        };
        Update: {
          color?: string | null;
          created_at?: string;
          id?: never;
          name?: string;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          created_at: string;
          granted_by: string | null;
          id: number;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          granted_by?: string | null;
          id?: never;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          granted_by?: string | null;
          id?: never;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      voice_call_attempts: {
        Row: {
          conversation_id: string | null;
          created_at: string;
          error_code: string | null;
          id: number;
          outcome: string;
          phone_hash: string | null;
          platform: string | null;
        };
        ComputedFields: never;
        Insert: {
          conversation_id?: string | null;
          created_at?: string;
          error_code?: string | null;
          id?: never;
          outcome: string;
          phone_hash?: string | null;
          platform?: string | null;
        };
        Update: {
          conversation_id?: string | null;
          created_at?: string;
          error_code?: string | null;
          id?: never;
          outcome?: string;
          phone_hash?: string | null;
          platform?: string | null;
        };
        Relationships: [];
      };
      voice_call_transcripts: {
        Row: {
          call_id: string;
          created_at: string;
          turns: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          call_id: string;
          created_at?: string;
          turns?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          call_id?: string;
          created_at?: string;
          turns?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "voice_call_transcripts_call_id_fkey";
            columns: ["call_id"];
            isOneToOne: true;
            referencedRelation: "voice_calls";
            referencedColumns: ["id"];
          },
        ];
      };
      voice_call_turns: {
        Row: {
          call_id: string;
          created_at: string;
          error_code: string | null;
          filler: boolean;
          first_text_ms: number | null;
          id: number;
          interrupted: boolean;
          knowledge_calls: number;
          knowledge_ms: number;
          model: string | null;
          recovered: string | null;
          retried: boolean;
          started_at: string;
          steps: number | null;
          total_ms: number | null;
          turn_index: number;
          used_knowledge_tool: boolean;
        };
        ComputedFields: never;
        Insert: {
          call_id: string;
          created_at?: string;
          error_code?: string | null;
          filler?: boolean;
          first_text_ms?: number | null;
          id?: never;
          interrupted?: boolean;
          knowledge_calls?: number;
          knowledge_ms?: number;
          model?: string | null;
          recovered?: string | null;
          retried?: boolean;
          started_at: string;
          steps?: number | null;
          total_ms?: number | null;
          turn_index: number;
          used_knowledge_tool?: boolean;
        };
        Update: {
          call_id?: string;
          created_at?: string;
          error_code?: string | null;
          filler?: boolean;
          first_text_ms?: number | null;
          id?: never;
          interrupted?: boolean;
          knowledge_calls?: number;
          knowledge_ms?: number;
          model?: string | null;
          recovered?: string | null;
          retried?: boolean;
          started_at?: string;
          steps?: number | null;
          total_ms?: number | null;
          turn_index?: number;
          used_knowledge_tool?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "voice_call_turns_call_id_fkey";
            columns: ["call_id"];
            isOneToOne: false;
            referencedRelation: "voice_calls";
            referencedColumns: ["id"];
          },
        ];
      };
      voice_calls: {
        Row: {
          agent_version_id: number | null;
          anonymized_at: string | null;
          caller_phone: string | null;
          consent_version: string | null;
          conversation_id: string;
          created_at: string;
          duration_seconds: number | null;
          end_reason: string | null;
          ended_at: string | null;
          enneagram_type: number | null;
          error_code: string | null;
          first_name: string | null;
          id: string;
          platform: string | null;
          started_at: string;
          transcript_consent: boolean;
        };
        ComputedFields: never;
        Insert: {
          agent_version_id?: number | null;
          anonymized_at?: string | null;
          caller_phone?: string | null;
          consent_version?: string | null;
          conversation_id: string;
          created_at?: string;
          duration_seconds?: never;
          end_reason?: string | null;
          ended_at?: string | null;
          enneagram_type?: number | null;
          error_code?: string | null;
          first_name?: string | null;
          id?: string;
          platform?: string | null;
          started_at?: string;
          transcript_consent?: boolean;
        };
        Update: {
          agent_version_id?: number | null;
          anonymized_at?: string | null;
          caller_phone?: string | null;
          consent_version?: string | null;
          conversation_id?: string;
          created_at?: string;
          duration_seconds?: never;
          end_reason?: string | null;
          ended_at?: string | null;
          enneagram_type?: number | null;
          error_code?: string | null;
          first_name?: string | null;
          id?: string;
          platform?: string | null;
          started_at?: string;
          transcript_consent?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "voice_calls_agent_version_id_fkey";
            columns: ["agent_version_id"];
            isOneToOne: false;
            referencedRelation: "ai_agent_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      whatsapp_connections: {
        Row: {
          access_token_ciphertext: string;
          agent_allowlist: string[];
          agent_enabled: boolean;
          business_id: string | null;
          connected_by: string | null;
          contacts_sync_request_id: string | null;
          created_at: string;
          disconnected_at: string | null;
          display_phone_number: string | null;
          history_sync_request_id: string | null;
          id: number;
          onboarded_at: string;
          phone_number_id: string;
          quality_rating: string | null;
          status: string;
          sync_error: string | null;
          updated_at: string;
          verified_name: string | null;
          waba_id: string;
        };
        ComputedFields: never;
        Insert: {
          access_token_ciphertext: string;
          agent_allowlist?: string[];
          agent_enabled?: boolean;
          business_id?: string | null;
          connected_by?: string | null;
          contacts_sync_request_id?: string | null;
          created_at?: string;
          disconnected_at?: string | null;
          display_phone_number?: string | null;
          history_sync_request_id?: string | null;
          id?: never;
          onboarded_at?: string;
          phone_number_id: string;
          quality_rating?: string | null;
          status?: string;
          sync_error?: string | null;
          updated_at?: string;
          verified_name?: string | null;
          waba_id: string;
        };
        Update: {
          access_token_ciphertext?: string;
          agent_allowlist?: string[];
          agent_enabled?: boolean;
          business_id?: string | null;
          connected_by?: string | null;
          contacts_sync_request_id?: string | null;
          created_at?: string;
          disconnected_at?: string | null;
          display_phone_number?: string | null;
          history_sync_request_id?: string | null;
          id?: never;
          onboarded_at?: string;
          phone_number_id?: string;
          quality_rating?: string | null;
          status?: string;
          sync_error?: string | null;
          updated_at?: string;
          verified_name?: string | null;
          waba_id?: string;
        };
        Relationships: [];
      };
      whatsapp_contacts: {
        Row: {
          bsuid: string;
          connection_id: number;
          created_at: string;
          display_name: string | null;
          id: string;
          notice_sent_at: string | null;
          opted_out_at: string | null;
          phone: string | null;
          username: string | null;
        };
        ComputedFields: never;
        Insert: {
          bsuid: string;
          connection_id: number;
          created_at?: string;
          display_name?: string | null;
          id?: string;
          notice_sent_at?: string | null;
          opted_out_at?: string | null;
          phone?: string | null;
          username?: string | null;
        };
        Update: {
          bsuid?: string;
          connection_id?: number;
          created_at?: string;
          display_name?: string | null;
          id?: string;
          notice_sent_at?: string | null;
          opted_out_at?: string | null;
          phone?: string | null;
          username?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "whatsapp_contacts_connection_id_fkey";
            columns: ["connection_id"];
            isOneToOne: false;
            referencedRelation: "whatsapp_connections";
            referencedColumns: ["id"];
          },
        ];
      };
      whatsapp_conversations: {
        Row: {
          agent_paused_until: string | null;
          contact_id: string;
          created_at: string;
          id: string;
          last_inbound_at: string | null;
          last_message_at: string;
        };
        ComputedFields: never;
        Insert: {
          agent_paused_until?: string | null;
          contact_id: string;
          created_at?: string;
          id?: string;
          last_inbound_at?: string | null;
          last_message_at?: string;
        };
        Update: {
          agent_paused_until?: string | null;
          contact_id?: string;
          created_at?: string;
          id?: string;
          last_inbound_at?: string | null;
          last_message_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "whatsapp_conversations_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: true;
            referencedRelation: "whatsapp_contacts";
            referencedColumns: ["id"];
          },
        ];
      };
      whatsapp_messages: {
        Row: {
          body: string | null;
          conversation_id: string;
          created_at: string;
          direction: string;
          error_code: string | null;
          id: number;
          kind: string;
          origin: string;
          status: string;
          wa_timestamp: string | null;
          wamid: string | null;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          conversation_id: string;
          created_at?: string;
          direction: string;
          error_code?: string | null;
          id?: never;
          kind?: string;
          origin: string;
          status: string;
          wa_timestamp?: string | null;
          wamid?: string | null;
        };
        Update: {
          body?: string | null;
          conversation_id?: string;
          created_at?: string;
          direction?: string;
          error_code?: string | null;
          id?: never;
          kind?: string;
          origin?: string;
          status?: string;
          wa_timestamp?: string | null;
          wamid?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "whatsapp_messages_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "whatsapp_conversations";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      admin_client_ai_summary: {
        Args: { p_user_id: string };
        Returns: {
          conversations: number;
          input_tokens: number;
          last_activity_at: string;
          messages: number;
          output_tokens: number;
        }[];
      };
      admin_client_detail: { Args: { p_user_id: string }; Returns: Json };
      admin_dashboard_metrics: {
        Args: { p_active_window_days?: number; p_currency?: string; p_from: string; p_to: string };
        Returns: Json;
      };
      admin_funnel: {
        Args: { p_from: string; p_to: string };
        Returns: {
          conversion_from_previous: number;
          step: string;
          step_order: number;
          total_events: number;
          unique_actors: number;
        }[];
      };
      admin_list_clients: {
        Args: { p_after?: number; p_limit?: number; p_search?: string };
        Returns: {
          assessment_completed_at: string;
          contact_id: number;
          created_at: string;
          email: string;
          full_name: string;
          phone: string;
          primary_type: string;
          stage: Database["public"]["Enums"]["crm_stage"];
          user_id: string;
        }[];
      };
      admin_new_users_series: {
        Args: { p_bucket?: string; p_from: string; p_to: string };
        Returns: {
          bucket_start: string;
          new_users: number;
        }[];
      };
      admin_register_professional: {
        Args: {
          p_bio?: string;
          p_full_name: string;
          p_registry_council: string;
          p_registry_number: string;
          p_registry_state: string;
          p_specialty_ids?: string[];
          p_user_id: string;
        };
        Returns: {
          bio: string | null;
          created_at: string;
          full_name: string;
          invite_accepted_at: string | null;
          invited_by: string | null;
          registry_council: string;
          registry_number: string;
          registry_state: string;
          updated_at: string;
          user_id: string;
          verification_note: string | null;
          verification_status: string;
          verified_at: string | null;
          verified_by: string | null;
          weekly_lead_capacity: number;
          whatsapp_phone: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "professionals";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      ai_publish_agent_version: {
        Args: { p_version_id: number };
        Returns: {
          created_at: string;
          created_by: string | null;
          id: number;
          identity: NonNullable<Json>;
          knowledge_enabled: boolean;
          label: string | null;
          max_output_tokens: number;
          model: string;
          persona: string;
          published_at: string | null;
          published_by: string | null;
          status: string;
          type_guides: NonNullable<Json>;
          updated_at: string;
          version: number;
        };
        SetofOptions: {
          from: "*";
          to: "ai_agent_versions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      assert_json_object: {
        Args: { p_label: string; p_max_bytes: number; p_value: Json };
        Returns: undefined;
      };
      capture_lead: {
        Args: {
          p_anonymous_id?: string;
          p_consents?: Json;
          p_email: string;
          p_full_name?: string;
          p_landing_slug?: string;
          p_phone?: string;
          p_properties?: Json;
          p_session_id?: string;
          p_utm?: Json;
        };
        Returns: {
          contact_id: number;
          is_new: boolean;
        }[];
      };
      crm_change_stage: {
        Args: {
          p_actor: string;
          p_actor_user_id: string;
          p_closed_reason?: string;
          p_expected_from: Database["public"]["Enums"]["crm_lead_stage"];
          p_lead_id: string;
          p_note: string;
          p_professional_id?: string;
          p_specialty?: string;
          p_summary?: string;
          p_to: Database["public"]["Enums"]["crm_lead_stage"];
        };
        Returns: boolean;
      };
      crm_ensure_lead: {
        Args: { p_contact_id: string };
        Returns: {
          agent_replying_since: string | null;
          assigned_professional_id: string | null;
          attention_reason: string | null;
          closed_at: string | null;
          closed_reason: string | null;
          created_at: string;
          desired_specialty: string | null;
          handed_off_at: string | null;
          id: string;
          needs_attention: boolean;
          qualification_summary: string | null;
          staff_last_read_at: string | null;
          stage: Database["public"]["Enums"]["crm_lead_stage"];
          stage_changed_at: string;
          updated_at: string;
          whatsapp_contact_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "crm_leads";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      crm_list_leads: {
        Args: { p_limit?: number };
        Returns: {
          agent_replying_since: string;
          assigned_professional_id: string;
          attention_reason: string;
          closed_at: string;
          closed_reason: string;
          contact_display_name: string;
          contact_opted_out_at: string;
          contact_phone: string;
          contact_username: string;
          conversation_id: string;
          created_at: string;
          desired_specialty: string;
          handed_off_at: string;
          id: string;
          last_message_at: string;
          last_message_direction: string;
          last_message_preview: string;
          needs_attention: boolean;
          qualification_summary: string;
          staff_last_read_at: string;
          stage: Database["public"]["Enums"]["crm_lead_stage"];
          stage_changed_at: string;
          unread_count: number;
          whatsapp_contact_id: string;
        }[];
      };
      crm_mark_lead_read: { Args: { p_lead_id: string }; Returns: undefined };
      crm_professional_candidates: {
        Args: { p_specialty: string };
        Returns: {
          bio: string;
          full_name: string;
          recent_handoffs: number;
          slot_count: number;
          specialty_slugs: string[];
          user_id: string;
          weekly_lead_capacity: number;
          whatsapp_phone: string;
        }[];
      };
      crm_set_attention: { Args: { p_lead_id: string; p_reason: string }; Returns: undefined };
      crm_staff_move_lead: {
        Args: {
          p_lead_id: string;
          p_note?: string;
          p_to: Database["public"]["Enums"]["crm_lead_stage"];
        };
        Returns: undefined;
      };
      current_contact_id: { Args: Record<PropertyKey, never>; Returns: number };
      has_active_consent: {
        Args: { p_contact_id: number; p_type: Database["public"]["Enums"]["consent_type"] };
        Returns: boolean;
      };
      has_any_role: {
        Args: { p_roles: Database["public"]["Enums"]["app_role"][] };
        Returns: boolean;
      };
      has_role: { Args: { p_role: Database["public"]["Enums"]["app_role"] }; Returns: boolean };
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean };
      issue_consent_revocation_token: {
        Args: {
          p_consent_types: Database["public"]["Enums"]["consent_type"][];
          p_contact_id: number;
          p_ttl?: string;
        };
        Returns: string;
      };
      match_ai_knowledge: {
        Args: { p_match_count?: number; p_min_similarity?: number; p_query_embedding: string };
        Returns: {
          chunk_id: number;
          content: string;
          document_id: string;
          document_title: string;
          similarity: number;
        }[];
      };
      phone_match_key: { Args: { p_phone: string }; Returns: string };
      resolve_acquisition: {
        Args: { p_landing_slug: string; p_utm: Json };
        Returns: {
          o_campaign_id: number;
          o_channel_id: number;
          o_landing_page_id: number;
        }[];
      };
      revoke_contact_consent_by_token: {
        Args: { p_token: string };
        Returns: {
          contact_id: number;
          revoked: Database["public"]["Enums"]["consent_type"][];
        }[];
      };
      save_enneagram_result: {
        Args: {
          p_answers: Json;
          p_attempt_ref: string;
          p_consents?: Json;
          p_email: string;
          p_full_name: string;
          p_ip_hash?: string;
          p_phone: string;
          p_primary_type: string;
          p_properties?: Json;
          p_scores: Json;
          p_scoring_version: string;
          p_utm?: Json;
        };
        Returns: {
          assessment_id: number;
          contact_id: number;
        }[];
      };
      sync_user_contact: {
        Args: { p_email: string; p_meta: Json; p_user_id: string };
        Returns: undefined;
      };
      track_event: {
        Args: {
          p_anonymous_id?: string;
          p_contact_id?: number;
          p_event_name: string;
          p_landing_slug?: string;
          p_properties?: Json;
          p_session_id?: string;
          p_user_id?: string;
          p_utm?: Json;
        };
        Returns: number;
      };
      verify_assessment_submission: {
        Args: { p_attempt_ref: string; p_method: string; p_verified_phone: string };
        Returns: {
          assessments_verified: number;
          consents_verified: number;
        }[];
      };
      voice_anomalies: {
        Args: {
          p_attempt_failure_pct?: number;
          p_from?: string;
          p_limit?: number;
          p_min_attempts_per_day?: number;
          p_min_turns_per_day?: number;
          p_threshold_ms?: number;
          p_to?: string;
        };
        Returns: {
          call_id: string;
          conversation_id: string;
          day: string;
          duration_s: number;
          error_code: string;
          first_text_ms: number;
          kind: string;
          occurred_at: string;
          outcome: string;
          platform: string;
          rate_pct: number;
          turn_index: number;
        }[];
      };
      voice_caller_assessment: {
        Args: { p_phone: string };
        Returns: {
          completed_at: string;
          contact_first_name: string;
          primary_type: number;
          scores: Json;
          scoring_version: string;
          wing: number;
        }[];
      };
      voice_daily_summary: {
        Args: { p_from?: string; p_to?: string };
        Returns: {
          attempts: number;
          avg_duration_s: number;
          bind_not_found: number;
          calls: number;
          day: string;
          duration_p50_s: number;
          duration_p90_s: number;
          first_text_p50_ms: number;
          first_text_p90_ms: number;
          first_text_p99_ms: number;
          pct_attempt_success: number;
          pct_dropped: number;
          pct_error: number;
          pct_turns_error: number;
          pct_turns_filler: number;
          pct_turns_recovered: number;
          pct_turns_with_knowledge: number;
          turns: number;
        }[];
      };
      voice_purge_expired: {
        Args: { p_retention_days?: number };
        Returns: {
          attempts_anonymized: number;
          calls_anonymized: number;
          transcripts_deleted: number;
        }[];
      };
      voice_recent_turns: {
        Args: { p_exclude_conversation?: string; p_limit?: number; p_phone: string };
        Returns: {
          content: string;
          role: string;
        }[];
      };
      voice_slow_turns: {
        Args: { p_from?: string; p_limit?: number; p_threshold_ms?: number; p_to?: string };
        Returns: {
          agent_version_id: number;
          call_id: string;
          conversation_id: string;
          first_text_ms: number;
          knowledge_calls: number;
          knowledge_ms: number;
          model: string;
          started_at: string;
          steps: number;
          total_ms: number;
          turn_id: number;
          turn_index: number;
          used_knowledge_tool: boolean;
        }[];
      };
      whatsapp_set_agent_paused: {
        Args: { p_conversation_id: string; p_paused: boolean };
        Returns: undefined;
      };
      whatsapp_update_agent_settings: {
        Args: { p_agent_enabled: boolean; p_allowlist: string[] };
        Returns: undefined;
      };
    };
    Enums: {
      app_role: "admin" | "collaborator" | "partner" | "client";
      consent_type:
        | "terms"
        | "privacy"
        | "marketing"
        | "ai_memory"
        | "enneagram_profile_share"
        | "assessment_storage"
        | "whatsapp_messages";
      crm_lead_stage: "new" | "onboarding" | "qualifying" | "handed_off" | "in_care" | "closed";
      crm_stage:
        | "visitor"
        | "lead_captured"
        | "lead_qualified"
        | "signup_started"
        | "signup_completed"
        | "test_started"
        | "test_completed"
        | "result_viewed"
        | "subscription_started"
        | "active_customer"
        | "recurring_customer"
        | "churned"
        | "reactivated";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "collaborator", "partner", "client"],
      consent_type: [
        "terms",
        "privacy",
        "marketing",
        "ai_memory",
        "enneagram_profile_share",
        "assessment_storage",
        "whatsapp_messages",
      ],
      crm_lead_stage: ["new", "onboarding", "qualifying", "handed_off", "in_care", "closed"],
      crm_stage: [
        "visitor",
        "lead_captured",
        "lead_qualified",
        "signup_started",
        "signup_completed",
        "test_started",
        "test_completed",
        "result_viewed",
        "subscription_started",
        "active_customer",
        "recurring_customer",
        "churned",
        "reactivated",
      ],
    },
  },
} as const;
