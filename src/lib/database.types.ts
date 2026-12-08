
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "assignment_progress": {
                  Row: {
                    "assignment_slug": string,"completed_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignment_slug": string,"completed_at"?: string,"user_id": string
                  }
                  Update: {
                    "assignment_slug"?: string,"completed_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"board_cells": {
                  Row: {
                    "board_id": string,"id": string,"position": number,"prompt_ref": string,"prompt_text": string
                  }
                  ComputedFields: never
                  Insert: {
                    "board_id": string,"id"?: string,"position": number,"prompt_ref": string,"prompt_text": string
                  }
                  Update: {
                    "board_id"?: string,"id"?: string,"position"?: number,"prompt_ref"?: string,"prompt_text"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "board_cells_board_id_fkey"
      columns: ["board_id"]
isOneToOne: false
      referencedRelation: "boards"
      referencedColumns: ["id"]
    }
                  ]
                },"board_codes": {
                  Row: {
                    "board_id": string,"code": string,"created_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "board_id": string,"code": string,"created_at"?: string
                  }
                  Update: {
                    "board_id"?: string,"code"?: string,"created_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "board_codes_board_id_fkey"
      columns: ["board_id"]
isOneToOne: true
      referencedRelation: "boards"
      referencedColumns: ["id"]
    }
                  ]
                },"board_invites": {
                  Row: {
                    "board_id": string,"created_at": string,"invitee_id": string,"inviter_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "board_id": string,"created_at"?: string,"invitee_id": string,"inviter_id": string
                  }
                  Update: {
                    "board_id"?: string,"created_at"?: string,"invitee_id"?: string,"inviter_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "board_invites_board_id_fkey"
      columns: ["board_id"]
isOneToOne: false
      referencedRelation: "boards"
      referencedColumns: ["id"]
    }
                  ]
                },"board_members": {
                  Row: {
                    "board_id": string,"joined_at": string,"modifier_ref": string | null,"modifier_text": string | null,"target_ref": string | null,"target_source": string | null,"target_text": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "board_id": string,"joined_at"?: string,"modifier_ref"?: string | null,"modifier_text"?: string | null,"target_ref"?: string | null,"target_source"?: string | null,"target_text"?: string | null,"user_id": string
                  }
                  Update: {
                    "board_id"?: string,"joined_at"?: string,"modifier_ref"?: string | null,"modifier_text"?: string | null,"target_ref"?: string | null,"target_source"?: string | null,"target_text"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "board_members_board_id_fkey"
      columns: ["board_id"]
isOneToOne: false
      referencedRelation: "boards"
      referencedColumns: ["id"]
    }
                  ]
                },"board_prompts": {
                  Row: {
                    "board_id": string,"ref": string,"text": string
                  }
                  ComputedFields: never
                  Insert: {
                    "board_id": string,"ref": string,"text": string
                  }
                  Update: {
                    "board_id"?: string,"ref"?: string,"text"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "board_prompts_board_id_fkey"
      columns: ["board_id"]
isOneToOne: false
      referencedRelation: "boards"
      referencedColumns: ["id"]
    }
                  ]
                },"board_swaps": {
                  Row: {
                    "board_id": string,"created_at": string,"member_id": string,"spinner_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "board_id": string,"created_at"?: string,"member_id": string,"spinner_id": string
                  }
                  Update: {
                    "board_id"?: string,"created_at"?: string,"member_id"?: string,"spinner_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "board_swaps_board_id_fkey"
      columns: ["board_id"]
isOneToOne: false
      referencedRelation: "boards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "board_swaps_board_id_member_id_fkey"
      columns: ["board_id","member_id"]
isOneToOne: true
      referencedRelation: "board_members"
      referencedColumns: ["board_id","user_id"]
    },{
      foreignKeyName: "board_swaps_board_id_spinner_id_fkey"
      columns: ["board_id","spinner_id"]
isOneToOne: true
      referencedRelation: "board_members"
      referencedColumns: ["board_id","user_id"]
    }
                  ]
                },"boards": {
                  Row: {
                    "assign_mode": string | null,"closed_at": string | null,"created_at": string,"deck_refs": (string)[],"ends_at": string | null,"extra_credit_ref": string | null,"extra_credit_text": string | null,"grid_size": number | null,"id": string,"name": string,"owner_id": string,"pool_size": number,"shared_target_ref": string | null,"shared_target_text": string | null,"shots_required": number,"swap_started_at": string | null,"target_mode": string,"template": string,"timer_minutes": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "assign_mode"?: string | null,"closed_at"?: string | null,"created_at"?: string,"deck_refs": (string)[],"ends_at"?: string | null,"extra_credit_ref"?: string | null,"extra_credit_text"?: string | null,"grid_size"?: number | null,"id"?: string,"name": string,"owner_id": string,"pool_size": number,"shared_target_ref"?: string | null,"shared_target_text"?: string | null,"shots_required"?: number,"swap_started_at"?: string | null,"target_mode": string,"template": string,"timer_minutes"?: number | null
                  }
                  Update: {
                    "assign_mode"?: string | null,"closed_at"?: string | null,"created_at"?: string,"deck_refs"?: (string)[],"ends_at"?: string | null,"extra_credit_ref"?: string | null,"extra_credit_text"?: string | null,"grid_size"?: number | null,"id"?: string,"name"?: string,"owner_id"?: string,"pool_size"?: number,"shared_target_ref"?: string | null,"shared_target_text"?: string | null,"shots_required"?: number,"swap_started_at"?: string | null,"target_mode"?: string,"template"?: string,"timer_minutes"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"decks": {
                  Row: {
                    "copied_from": string | null,"created_at": string,"id": string,"kind": string,"name": string,"owner_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "copied_from"?: string | null,"created_at"?: string,"id"?: string,"kind": string,"name": string,"owner_id": string
                  }
                  Update: {
                    "copied_from"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"name"?: string,"owner_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"friendships": {
                  Row: {
                    "created_at": string,"requester_id": string,"responded_at": string | null,"status": string,"user_high": string,"user_low": string,"withdrawn": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"requester_id": string,"responded_at"?: string | null,"status": string,"user_high": string,"user_low": string,"withdrawn"?: boolean
                  }
                  Update: {
                    "created_at"?: string,"requester_id"?: string,"responded_at"?: string | null,"status"?: string,"user_high"?: string,"user_low"?: string,"withdrawn"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"lesson_bookmarks": {
                  Row: {
                    "created_at": string,"lesson_slug": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"lesson_slug": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"lesson_slug"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"lesson_progress": {
                  Row: {
                    "lesson_slug": string,"read_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "lesson_slug": string,"read_at"?: string,"user_id": string
                  }
                  Update: {
                    "lesson_slug"?: string,"read_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notification_board_mutes": {
                  Row: {
                    "board_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "board_id": string,"user_id": string
                  }
                  Update: {
                    "board_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_board_mutes_board_id_fkey"
      columns: ["board_id"]
isOneToOne: false
      referencedRelation: "boards"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_prefs": {
                  Row: {
                    "board_invites": boolean,"board_shots": boolean,"friends": boolean,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "board_invites"?: boolean,"board_shots"?: boolean,"friends"?: boolean,"user_id": string
                  }
                  Update: {
                    "board_invites"?: boolean,"board_shots"?: boolean,"friends"?: boolean,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notifications": {
                  Row: {
                    "actor_id": string,"board_id": string | null,"created_at": string,"id": string,"kind": string,"push_due": boolean,"pushed_at": string | null,"read_at": string | null,"shot_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"board_id"?: string | null,"created_at"?: string,"id"?: string,"kind": string,"push_due"?: boolean,"pushed_at"?: string | null,"read_at"?: string | null,"shot_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "actor_id"?: string,"board_id"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"push_due"?: boolean,"pushed_at"?: string | null,"read_at"?: string | null,"shot_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_board_id_fkey"
      columns: ["board_id"]
isOneToOne: false
      referencedRelation: "boards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_shot_id_fkey"
      columns: ["shot_id"]
isOneToOne: false
      referencedRelation: "shots"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string | null,"gear_profile": string | null,"home_timezone": string | null,"id": string,"is_admin": boolean,"share_by_default": boolean,"theme_accent": string,"theme_scheme": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name"?: string | null,"gear_profile"?: string | null,"home_timezone"?: string | null,"id": string,"is_admin"?: boolean,"share_by_default"?: boolean,"theme_accent"?: string,"theme_scheme"?: string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string | null,"gear_profile"?: string | null,"home_timezone"?: string | null,"id"?: string,"is_admin"?: boolean,"share_by_default"?: boolean,"theme_accent"?: string,"theme_scheme"?: string
                  }
                  Relationships: [
                    
                  ]
                },"prompts": {
                  Row: {
                    "created_at": string,"deck_id": string,"id": string,"position": number,"text": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deck_id": string,"id"?: string,"position"?: number,"text": string
                  }
                  Update: {
                    "created_at"?: string,"deck_id"?: string,"id"?: string,"position"?: number,"text"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "prompts_deck_id_fkey"
      columns: ["deck_id"]
isOneToOne: false
      referencedRelation: "decks"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"id": string,"p256dh": string,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"id"?: string,"p256dh": string,"user_agent"?: string | null,"user_id": string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"p256dh"?: string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reactions": {
                  Row: {
                    "created_at": string,"prompt_key": string,"reactor_id": string,"shot_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"prompt_key": string,"reactor_id"?: string,"shot_id": string
                  }
                  Update: {
                    "created_at"?: string,"prompt_key"?: string,"reactor_id"?: string,"shot_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reactions_shot_id_fkey"
      columns: ["shot_id"]
isOneToOne: false
      referencedRelation: "shots"
      referencedColumns: ["id"]
    }
                  ]
                },"reports": {
                  Row: {
                    "created_at": string,"id": string,"reason": string,"reporter_id": string,"resolution": string | null,"resolved_at": string | null,"shot_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"reason": string,"reporter_id"?: string,"resolution"?: string | null,"resolved_at"?: string | null,"shot_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"reason"?: string,"reporter_id"?: string,"resolution"?: string | null,"resolved_at"?: string | null,"shot_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_shot_id_fkey"
      columns: ["shot_id"]
isOneToOne: false
      referencedRelation: "shots"
      referencedColumns: ["id"]
    }
                  ]
                },"shot_links": {
                  Row: {
                    "assignment_slug": string | null,"board_cell_id": string | null,"board_id": string | null,"shot_id": string,"spin_id": string | null,"techniques": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "assignment_slug"?: string | null,"board_cell_id"?: string | null,"board_id"?: string | null,"shot_id": string,"spin_id"?: string | null,"techniques"?: (string)[]
                  }
                  Update: {
                    "assignment_slug"?: string | null,"board_cell_id"?: string | null,"board_id"?: string | null,"shot_id"?: string,"spin_id"?: string | null,"techniques"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "shot_links_board_cell_fkey"
      columns: ["board_cell_id","board_id"]
isOneToOne: false
      referencedRelation: "board_cells"
      referencedColumns: ["id","board_id"]
    },{
      foreignKeyName: "shot_links_board_id_fkey"
      columns: ["board_id"]
isOneToOne: false
      referencedRelation: "boards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shot_links_shot_id_fkey"
      columns: ["shot_id"]
isOneToOne: false
      referencedRelation: "shots"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shot_links_spin_id_fkey"
      columns: ["spin_id"]
isOneToOne: false
      referencedRelation: "spins"
      referencedColumns: ["id"]
    }
                  ]
                },"shot_notes": {
                  Row: {
                    "owner_id": string,"self_critique": string,"shot_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "owner_id": string,"self_critique": string,"shot_id": string
                  }
                  Update: {
                    "owner_id"?: string,"self_critique"?: string,"shot_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shot_notes_shot_id_fkey"
      columns: ["shot_id"]
isOneToOne: true
      referencedRelation: "shots"
      referencedColumns: ["id"]
    }
                  ]
                },"shot_pairs": {
                  Row: {
                    "after_shot_id": string,"before_shot_id": string,"created_at": string,"id": string,"owner_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "after_shot_id": string,"before_shot_id": string,"created_at"?: string,"id"?: string,"owner_id": string
                  }
                  Update: {
                    "after_shot_id"?: string,"before_shot_id"?: string,"created_at"?: string,"id"?: string,"owner_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shot_pairs_after_shot_id_fkey"
      columns: ["after_shot_id"]
isOneToOne: true
      referencedRelation: "shots"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shot_pairs_before_shot_id_fkey"
      columns: ["before_shot_id"]
isOneToOne: false
      referencedRelation: "shots"
      referencedColumns: ["id"]
    }
                  ]
                },"shots": {
                  Row: {
                    "aperture": number | null,"created_at": string,"device_type": string,"focal_mm": number | null,"id": string,"is_hidden": boolean,"is_shared": boolean,"iso": number | null,"lens": string | null,"owner_id": string,"shutter": string | null,"taken_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "aperture"?: number | null,"created_at"?: string,"device_type": string,"focal_mm"?: number | null,"id": string,"is_hidden"?: boolean,"is_shared"?: boolean,"iso"?: number | null,"lens"?: string | null,"owner_id": string,"shutter"?: string | null,"taken_at"?: string | null
                  }
                  Update: {
                    "aperture"?: number | null,"created_at"?: string,"device_type"?: string,"focal_mm"?: number | null,"id"?: string,"is_hidden"?: boolean,"is_shared"?: boolean,"iso"?: number | null,"lens"?: string | null,"owner_id"?: string,"shutter"?: string | null,"taken_at"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"spins": {
                  Row: {
                    "created_at": string,"id": string,"modifier_ref": string | null,"modifier_text": string | null,"owner_id": string,"prompt_ref": string,"prompt_text": string,"spun_at": string,"timer_ends_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id": string,"modifier_ref"?: string | null,"modifier_text"?: string | null,"owner_id": string,"prompt_ref": string,"prompt_text": string,"spun_at": string,"timer_ends_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"modifier_ref"?: string | null,"modifier_text"?: string | null,"owner_id"?: string,"prompt_ref"?: string,"prompt_text"?: string,"spun_at"?: string,"timer_ends_at"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"technique_guesses": {
                  Row: {
                    "created_at": string,"guesser_id": string,"shot_id": string,"technique": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"guesser_id": string,"shot_id": string,"technique": string
                  }
                  Update: {
                    "created_at"?: string,"guesser_id"?: string,"shot_id"?: string,"technique"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "technique_guesses_shot_id_fkey"
      columns: ["shot_id"]
isOneToOne: false
      referencedRelation: "shots"
      referencedColumns: ["id"]
    }
                  ]
                },"upload_grants": {
                  Row: {
                    "issued_at": string,"shot_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "issued_at"?: string,"shot_id": string,"user_id": string
                  }
                  Update: {
                    "issued_at"?: string,"shot_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_board_invite":
{ Args: { "p_board_id": string }; Returns: string
                           },
"actor_username":
{ Args: { "p_user_id": string }; Returns: string
                           },
"admin_accounts":
{ Args: Record<PropertyKey, never>; Returns: {
              "banned_until": string,"created_at": string,"is_admin": boolean,"last_sign_in_at": string,"user_id": string,"username": string
            }[]
                           },
"admin_boards_created":
{ Args: { "p_user_id": string }; Returns: number
                           },
"admin_last_grant_at":
{ Args: { "p_user_id": string }; Returns: string
                           },
"admin_shot_counts":
{ Args: Record<PropertyKey, never>; Returns: {
              "owner_id": string,"shot_count": number
            }[]
                           },
"admin_target_is_admin":
{ Args: { "p_user_id": string }; Returns: boolean
                           },
"admin_upload_grant_ids":
{ Args: { "p_user_id": string }; Returns: string[]
                           },
"board_invitable_friends":
{ Args: { "p_board_id": string }; Returns: {
              "display_name": string,"state": string,"username": string
            }[]
                           },
"board_member_names":
{ Args: { "p_board_id": string }; Returns: {
              "display_name": string,"user_id": string,"username": string
            }[]
                           },
"cancel_board_invite":
{ Args: { "p_board_id": string,"p_username": string }; Returns: undefined
                           },
"close_board":
{ Args: { "p_board_id": string }; Returns: undefined
                           },
"create_board":
{ Args: { "p_cells"?: Json,"p_settings": Json }; Returns: string
                           },
"create_shot":
{ Args: { "p_aperture": number,"p_device_type": string,"p_focal_mm": number,"p_id": string,"p_is_shared"?: boolean,"p_iso": number,"p_lens": string,"p_links"?: Json,"p_shutter": string,"p_taken_at": string }; Returns: undefined
                           },
"decline_board_invite":
{ Args: { "p_board_id": string }; Returns: undefined
                           },
"incoming_friend_request_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"invite_to_board":
{ Args: { "p_board_id": string,"p_username": string }; Returns: undefined
                           },
"join_board":
{ Args: { "p_code": string }; Returns: string
                           },
"join_board_preview":
{ Args: { "p_code": string }; Returns: {
              "board_id": string,"name": string
            }[]
                           },
"keepalive":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"mark_notifications_read":
{ Args: { "p_id"?: string }; Returns: undefined
                           },
"my_board_invites":
{ Args: Record<PropertyKey, never>; Returns: {
              "board_id": string,"board_name": string,"created_at": string,"inviter_display_name": string,"inviter_username": string
            }[]
                           },
"my_friends":
{ Args: Record<PropertyKey, never>; Returns: {
              "display_name": string,"since": string,"state": string,"username": string
            }[]
                           },
"my_notifications":
{ Args: Record<PropertyKey, never>; Returns: {
              "actor_name": string,"board_name": string,"created_at": string,"id": string,"kind": string,"read_at": string,"target_path": string
            }[]
                           },
"pending_board_invite_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"private_function_privileges":
{ Args: Record<PropertyKey, never>; Returns: {
              "anon_can_execute": boolean,"authenticated_can_execute": boolean,"function_name": string,"is_trigger": boolean
            }[]
                           },
"private_table_privileges":
{ Args: Record<PropertyKey, never>; Returns: {
              "anon_has_any": boolean,"authenticated_has_any": boolean,"table_name": string
            }[]
                           },
"regenerate_board_code":
{ Args: { "p_board_id": string }; Returns: string
                           },
"register_push_subscription":
{ Args: { "p_auth": string,"p_endpoint": string,"p_p256dh": string,"p_user_agent": string }; Returns: undefined
                           },
"remove_board_member":
{ Args: { "p_board_id": string,"p_user_id": string }; Returns: undefined
                           },
"remove_friend":
{ Args: { "p_username": string }; Returns: undefined
                           },
"resolve_shot_reports":
{ Args: { "p_action": string,"p_shot_id": string }; Returns: undefined
                           },
"respond_friend_request":
{ Args: { "p_accept": boolean,"p_username": string }; Returns: undefined
                           },
"send_friend_request":
{ Args: { "p_username": string }; Returns: string
                           },
"set_board_pool":
{ Args: { "p_board_id": string,"p_prompts": Json }; Returns: undefined
                           },
"set_member_target":
{ Args: { "p_board_id": string,"p_member_id": string,"p_ref"?: string,"p_source": string }; Returns: undefined
                           },
"start_swap":
{ Args: { "p_board_id": string }; Returns: undefined
                           },
"undo_decline":
{ Args: { "p_username": string }; Returns: undefined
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
