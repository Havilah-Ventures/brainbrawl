
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "accounts": {
                  Row: {
                    "birth_year": number,"country": string,"created_at": string,"display_name": string,"last_seen_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "birth_year": number,"country": string,"created_at"?: string,"display_name": string,"last_seen_at"?: string,"user_id": string
                  }
                  Update: {
                    "birth_year"?: number,"country"?: string,"created_at"?: string,"display_name"?: string,"last_seen_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"answers": {
                  Row: {
                    "choice": number,"correct": boolean | null,"id": string,"player_id": string,"points": number | null,"received_at": string,"round_id": string,"speed_points": number | null,"streak_points": number | null,"t_ms": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "choice": number,"correct"?: boolean | null,"id"?: string,"player_id": string,"points"?: number | null,"received_at"?: string,"round_id": string,"speed_points"?: number | null,"streak_points"?: number | null,"t_ms"?: number | null
                  }
                  Update: {
                    "choice"?: number,"correct"?: boolean | null,"id"?: string,"player_id"?: string,"points"?: number | null,"received_at"?: string,"round_id"?: string,"speed_points"?: number | null,"streak_points"?: number | null,"t_ms"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "answers_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "room_players"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "answers_round_id_fkey"
      columns: ["round_id"]
isOneToOne: false
      referencedRelation: "rounds"
      referencedColumns: ["id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "id": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"sort": number
                  }
                  Update: {
                    "id"?: string,"sort"?: number
                  }
                  Relationships: [
                    
                  ]
                },"daily_answers": {
                  Row: {
                    "attempt_id": string,"choice": number | null,"ends_at": string,"opened_at": string,"outcome": string | null,"points": number | null,"position": number,"received_at": string | null,"speed_points": number | null,"streak": number | null,"streak_points": number | null,"t_ms": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt_id": string,"choice"?: number | null,"ends_at": string,"opened_at"?: string,"outcome"?: string | null,"points"?: number | null,"position": number,"received_at"?: string | null,"speed_points"?: number | null,"streak"?: number | null,"streak_points"?: number | null,"t_ms"?: number | null
                  }
                  Update: {
                    "attempt_id"?: string,"choice"?: number | null,"ends_at"?: string,"opened_at"?: string,"outcome"?: string | null,"points"?: number | null,"position"?: number,"received_at"?: string | null,"speed_points"?: number | null,"streak"?: number | null,"streak_points"?: number | null,"t_ms"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_answers_attempt_id_fkey"
      columns: ["attempt_id"]
isOneToOne: false
      referencedRelation: "daily_attempts"
      referencedColumns: ["id"]
    }
                  ]
                },"daily_attempts": {
                  Row: {
                    "correct_count": number | null,"date": string,"finished_at": string | null,"id": string,"kind": string,"points": number | null,"started_at": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "correct_count"?: number | null,"date": string,"finished_at"?: string | null,"id"?: string,"kind": string,"points"?: number | null,"started_at"?: string,"status"?: string,"user_id": string
                  }
                  Update: {
                    "correct_count"?: number | null,"date"?: string,"finished_at"?: string | null,"id"?: string,"kind"?: string,"points"?: number | null,"started_at"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_attempts_date_fkey"
      columns: ["date"]
isOneToOne: false
      referencedRelation: "daily_puzzles"
      referencedColumns: ["date"]
    }
                  ]
                },"daily_players": {
                  Row: {
                    "freeze_weeks": (string)[],"last_seen_at": string,"streak_best": number,"streak_current": number,"streak_last_date": string | null,"user_id": string,"zone": string,"zone_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "freeze_weeks"?: (string)[],"last_seen_at"?: string,"streak_best"?: number,"streak_current"?: number,"streak_last_date"?: string | null,"user_id": string,"zone": string,"zone_date": string
                  }
                  Update: {
                    "freeze_weeks"?: (string)[],"last_seen_at"?: string,"streak_best"?: number,"streak_current"?: number,"streak_last_date"?: string | null,"user_id"?: string,"zone"?: string,"zone_date"?: string
                  }
                  Relationships: [
                    
                  ]
                },"daily_puzzles": {
                  Row: {
                    "answer_grace_ms": number,"created_at": string,"date": string,"ruleset_version": number,"source": string,"theme": string | null,"time_limit_ms": number
                  }
                  ComputedFields: never
                  Insert: {
                    "answer_grace_ms"?: number,"created_at"?: string,"date": string,"ruleset_version"?: number,"source": string,"theme"?: string | null,"time_limit_ms"?: number
                  }
                  Update: {
                    "answer_grace_ms"?: number,"created_at"?: string,"date"?: string,"ruleset_version"?: number,"source"?: string,"theme"?: string | null,"time_limit_ms"?: number
                  }
                  Relationships: [
                    
                  ]
                },"daily_questions": {
                  Row: {
                    "date": string,"option_order": (number)[],"position": number,"question_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "date": string,"option_order": (number)[],"position": number,"question_id": string
                  }
                  Update: {
                    "date"?: string,"option_order"?: (number)[],"position"?: number,"question_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_questions_date_fkey"
      columns: ["date"]
isOneToOne: false
      referencedRelation: "daily_puzzles"
      referencedColumns: ["date"]
    },{
      foreignKeyName: "daily_questions_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                },"daily_settings": {
                  Row: {
                    "id": boolean,"launch_date": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"launch_date"?: string | null
                  }
                  Update: {
                    "id"?: boolean,"launch_date"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"game_events": {
                  Row: {
                    "country": string | null,"created_at": string,"game_id": string | null,"id": number,"lang": string | null,"mode": string | null,"payload": NonNullable<Json>,"player_id": string | null,"referral": string | null,"room_id": string | null,"round_id": string | null,"state_version": number,"type": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "country"?: string | null,"created_at"?: string,"game_id"?: string | null,"id"?: never,"lang"?: string | null,"mode"?: string | null,"payload"?: NonNullable<Json>,"player_id"?: string | null,"referral"?: string | null,"room_id"?: string | null,"round_id"?: string | null,"state_version": number,"type": string,"user_id"?: string | null
                  }
                  Update: {
                    "country"?: string | null,"created_at"?: string,"game_id"?: string | null,"id"?: never,"lang"?: string | null,"mode"?: string | null,"payload"?: NonNullable<Json>,"player_id"?: string | null,"referral"?: string | null,"room_id"?: string | null,"round_id"?: string | null,"state_version"?: number,"type"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "game_events_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "game_events_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "room_players"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "game_events_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "game_events_round_id_fkey"
      columns: ["round_id"]
isOneToOne: false
      referencedRelation: "rounds"
      referencedColumns: ["id"]
    }
                  ]
                },"game_feedback": {
                  Row: {
                    "fun": number,"game_id": string,"moment": string | null,"play_again": boolean,"player_id": string,"sent_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "fun": number,"game_id": string,"moment"?: string | null,"play_again": boolean,"player_id": string,"sent_at"?: string
                  }
                  Update: {
                    "fun"?: number,"game_id"?: string,"moment"?: string | null,"play_again"?: boolean,"player_id"?: string,"sent_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "game_feedback_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "game_feedback_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "room_players"
      referencedColumns: ["id"]
    }
                  ]
                },"game_players": {
                  Row: {
                    "best_streak": number,"correct_count": number,"correct_t_ms": number,"first_round_no": number,"game_id": string,"halftime_rank": number | null,"player_id": string,"prev_rank": number | null,"rank": number,"score": number,"streak": number
                  }
                  ComputedFields: never
                  Insert: {
                    "best_streak"?: number,"correct_count"?: number,"correct_t_ms"?: number,"first_round_no"?: number,"game_id": string,"halftime_rank"?: number | null,"player_id": string,"prev_rank"?: number | null,"rank"?: number,"score"?: number,"streak"?: number
                  }
                  Update: {
                    "best_streak"?: number,"correct_count"?: number,"correct_t_ms"?: number,"first_round_no"?: number,"game_id"?: string,"halftime_rank"?: number | null,"player_id"?: string,"prev_rank"?: number | null,"rank"?: number,"score"?: number,"streak"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "game_players_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "game_players_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "room_players"
      referencedColumns: ["id"]
    }
                  ]
                },"games": {
                  Row: {
                    "answer_grace_ms": number,"awards": Json | null,"finished_at": string | null,"id": string,"pacing": NonNullable<Json>,"question_count": number,"room_id": string,"ruleset_id": string,"ruleset_version": number,"seed": number,"seq": number,"settings": NonNullable<Json>,"started_at": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer_grace_ms"?: number,"awards"?: Json | null,"finished_at"?: string | null,"id"?: string,"pacing": NonNullable<Json>,"question_count": number,"room_id": string,"ruleset_id": string,"ruleset_version": number,"seed": number,"seq": number,"settings": NonNullable<Json>,"started_at"?: string,"status"?: string
                  }
                  Update: {
                    "answer_grace_ms"?: number,"awards"?: Json | null,"finished_at"?: string | null,"id"?: string,"pacing"?: NonNullable<Json>,"question_count"?: number,"room_id"?: string,"ruleset_id"?: string,"ruleset_version"?: number,"seed"?: number,"seq"?: number,"settings"?: NonNullable<Json>,"started_at"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "games_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    }
                  ]
                },"identity_moves": {
                  Row: {
                    "code_hash": string,"created_at": string,"expires_at": string,"id": string,"take_back_hash": string,"taken_back_at": string | null,"token": string | null,"used_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code_hash": string,"created_at"?: string,"expires_at": string,"id"?: string,"take_back_hash": string,"taken_back_at"?: string | null,"token"?: string | null,"used_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "code_hash"?: string,"created_at"?: string,"expires_at"?: string,"id"?: string,"take_back_hash"?: string,"taken_back_at"?: string | null,"token"?: string | null,"used_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"mailing_list": {
                  Row: {
                    "confirmed_at": string | null,"consent_version": string,"consented_at": string,"country": string | null,"email": string,"signed_up_at": string,"source": string,"unsubscribe_token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "confirmed_at"?: string | null,"consent_version": string,"consented_at"?: string,"country"?: string | null,"email": string,"signed_up_at"?: string,"source": string,"unsubscribe_token"?: string
                  }
                  Update: {
                    "confirmed_at"?: string | null,"consent_version"?: string,"consented_at"?: string,"country"?: string | null,"email"?: string,"signed_up_at"?: string,"source"?: string,"unsubscribe_token"?: string
                  }
                  Relationships: [
                    
                  ]
                },"metrics_answers_daily": {
                  Row: {
                    "answered": number,"correct": number,"day": string,"difficulty": string,"median_ms": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "answered": number,"correct": number,"day": string,"difficulty": string,"median_ms"?: number | null
                  }
                  Update: {
                    "answered"?: number,"correct"?: number,"day"?: string,"difficulty"?: string,"median_ms"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"metrics_cohorts": {
                  Row: {
                    "cohort_day": string,"day_n": number,"players": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cohort_day": string,"day_n": number,"players": number
                  }
                  Update: {
                    "cohort_day"?: string,"day_n"?: number,"players"?: number
                  }
                  Relationships: [
                    
                  ]
                },"metrics_daily": {
                  Row: {
                    "day": string,"games_finished": number,"games_started": number,"median_game_s": number | null,"players_per_game": number | null,"players_total": number,"rematch_votes": number,"rematches_started": number,"returning_players": number,"rooms_created": number,"solo_games_finished": number,"solo_games_started": number
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"games_finished": number,"games_started": number,"median_game_s"?: number | null,"players_per_game"?: number | null,"players_total": number,"rematch_votes": number,"rematches_started": number,"returning_players": number,"rooms_created": number,"solo_games_finished"?: number,"solo_games_started"?: number
                  }
                  Update: {
                    "day"?: string,"games_finished"?: number,"games_started"?: number,"median_game_s"?: number | null,"players_per_game"?: number | null,"players_total"?: number,"rematch_votes"?: number,"rematches_started"?: number,"returning_players"?: number,"rooms_created"?: number,"solo_games_finished"?: number,"solo_games_started"?: number
                  }
                  Relationships: [
                    
                  ]
                },"metrics_reach_daily": {
                  Row: {
                    "day": string,"dimension": string,"players": number,"value": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"dimension": string,"players": number,"value": string
                  }
                  Update: {
                    "day"?: string,"dimension"?: string,"players"?: number,"value"?: string
                  }
                  Relationships: [
                    
                  ]
                },"metrics_referrals_daily": {
                  Row: {
                    "day": string,"joins": number,"new_hosts": number,"new_players": number,"referral": string,"rooms_created": number
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"joins": number,"new_hosts"?: number,"new_players": number,"referral": string,"rooms_created"?: number
                  }
                  Update: {
                    "day"?: string,"joins"?: number,"new_hosts"?: number,"new_players"?: number,"referral"?: string,"rooms_created"?: number
                  }
                  Relationships: [
                    
                  ]
                },"player_firsts": {
                  Row: {
                    "first_at": string,"referral": string | null,"room_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "first_at"?: string,"referral"?: string | null,"room_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "first_at"?: string,"referral"?: string | null,"room_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "player_firsts_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    }
                  ]
                },"question_firsts": {
                  Row: {
                    "question_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "question_id": string,"user_id": string
                  }
                  Update: {
                    "question_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_firsts_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                },"question_report_totals": {
                  Row: {
                    "question_id": string,"reason": string,"reports": number
                  }
                  ComputedFields: never
                  Insert: {
                    "question_id": string,"reason": string,"reports"?: number
                  }
                  Update: {
                    "question_id"?: string,"reason"?: string,"reports"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_report_totals_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                },"question_reports": {
                  Row: {
                    "mode": string,"question_id": string,"reason": string,"reported_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "mode": string,"question_id": string,"reason": string,"reported_at"?: string,"user_id": string
                  }
                  Update: {
                    "mode"?: string,"question_id"?: string,"reason"?: string,"reported_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_reports_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                },"question_reviews": {
                  Row: {
                    "flagged_at": string,"held": boolean,"note": string | null,"question_id": string,"resolved_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "flagged_at"?: string,"held"?: boolean,"note"?: string | null,"question_id": string,"resolved_at"?: string | null
                  }
                  Update: {
                    "flagged_at"?: string,"held"?: boolean,"note"?: string | null,"question_id"?: string,"resolved_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_reviews_question_id_fkey"
      columns: ["question_id"]
isOneToOne: true
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                },"question_stats": {
                  Row: {
                    "answered": number,"correct": number,"mode": string,"picks": (number)[],"question_id": string,"shown": number,"time_buckets": (number)[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answered"?: number,"correct"?: number,"mode": string,"picks"?: (number)[],"question_id": string,"shown"?: number,"time_buckets"?: (number)[],"updated_at"?: string
                  }
                  Update: {
                    "answered"?: number,"correct"?: number,"mode"?: string,"picks"?: (number)[],"question_id"?: string,"shown"?: number,"time_buckets"?: (number)[],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_stats_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                },"questions": {
                  Row: {
                    "age_rating": string,"approved_at": string | null,"category_id": string,"confidence": number | null,"correct_index": number,"created_at": string,"deeper": string | null,"difficulty_declared": string,"difficulty_observed": number | null,"explanation": string,"generation_model": string | null,"id": string,"locale": string,"options": (string)[],"prompt_version": string | null,"ref": string,"regions": (string)[],"reviewer_id": string | null,"reviewer_notes": string | null,"source_quote": string,"source_url": string,"status": string,"tags": (string)[],"text": string,"verification_status": string,"verifier_model": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "age_rating": string,"approved_at"?: string | null,"category_id": string,"confidence"?: number | null,"correct_index": number,"created_at"?: string,"deeper"?: string | null,"difficulty_declared": string,"difficulty_observed"?: number | null,"explanation": string,"generation_model"?: string | null,"id"?: string,"locale"?: string,"options": (string)[],"prompt_version"?: string | null,"ref": string,"regions"?: (string)[],"reviewer_id"?: string | null,"reviewer_notes"?: string | null,"source_quote": string,"source_url": string,"status"?: string,"tags"?: (string)[],"text": string,"verification_status"?: string,"verifier_model"?: string | null
                  }
                  Update: {
                    "age_rating"?: string,"approved_at"?: string | null,"category_id"?: string,"confidence"?: number | null,"correct_index"?: number,"created_at"?: string,"deeper"?: string | null,"difficulty_declared"?: string,"difficulty_observed"?: number | null,"explanation"?: string,"generation_model"?: string | null,"id"?: string,"locale"?: string,"options"?: (string)[],"prompt_version"?: string | null,"ref"?: string,"regions"?: (string)[],"reviewer_id"?: string | null,"reviewer_notes"?: string | null,"source_quote"?: string,"source_url"?: string,"status"?: string,"tags"?: (string)[],"text"?: string,"verification_status"?: string,"verifier_model"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "questions_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"rate_limits": {
                  Row: {
                    "hits": number,"key": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "hits"?: number,"key": string,"window_start": string
                  }
                  Update: {
                    "hits"?: number,"key"?: string,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rematch_votes": {
                  Row: {
                    "game_id": string,"player_id": string,"voted_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "game_id": string,"player_id": string,"voted_at"?: string
                  }
                  Update: {
                    "game_id"?: string,"player_id"?: string,"voted_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rematch_votes_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rematch_votes_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "room_players"
      referencedColumns: ["id"]
    }
                  ]
                },"room_players": {
                  Row: {
                    "avatar": NonNullable<Json>,"avatar_preset_id": string | null,"id": string,"joined_at": string,"last_seen_at": string,"left_at": string | null,"nickname": string,"nickname_key": string,"removed_at": string | null,"room_id": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar": NonNullable<Json>,"avatar_preset_id"?: never,"id"?: string,"joined_at"?: string,"last_seen_at"?: string,"left_at"?: string | null,"nickname": string,"nickname_key": string,"removed_at"?: string | null,"room_id": string,"status"?: string,"user_id": string
                  }
                  Update: {
                    "avatar"?: NonNullable<Json>,"avatar_preset_id"?: never,"id"?: string,"joined_at"?: string,"last_seen_at"?: string,"left_at"?: string | null,"nickname"?: string,"nickname_key"?: string,"removed_at"?: string | null,"room_id"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "room_players_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    }
                  ]
                },"rooms": {
                  Row: {
                    "closed_at": string | null,"code": string,"created_at": string,"created_by": string,"current_game_id": string | null,"host_player_id": string | null,"id": string,"last_activity_at": string,"settings": NonNullable<Json>,"solo": boolean,"state_version": number,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"code": string,"created_at"?: string,"created_by": string,"current_game_id"?: string | null,"host_player_id"?: string | null,"id"?: string,"last_activity_at"?: string,"settings": NonNullable<Json>,"solo"?: boolean,"state_version"?: number,"status"?: string
                  }
                  Update: {
                    "closed_at"?: string | null,"code"?: string,"created_at"?: string,"created_by"?: string,"current_game_id"?: string | null,"host_player_id"?: string | null,"id"?: string,"last_activity_at"?: string,"settings"?: NonNullable<Json>,"solo"?: boolean,"state_version"?: number,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rooms_current_game_fk"
      columns: ["current_game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rooms_host_player_fk"
      columns: ["host_player_id"]
isOneToOne: false
      referencedRelation: "room_players"
      referencedColumns: ["id"]
    }
                  ]
                },"rounds": {
                  Row: {
                    "closed_at": string | null,"correct_choice": number | null,"ends_at": string | null,"game_id": string,"id": string,"intro_at": string | null,"option_order": (number)[],"question_id": string,"revealed_at": string | null,"round_no": number,"status": string,"summary": Json | null,"time_limit_ms": number
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"correct_choice"?: number | null,"ends_at"?: string | null,"game_id": string,"id"?: string,"intro_at"?: string | null,"option_order": (number)[],"question_id": string,"revealed_at"?: string | null,"round_no": number,"status"?: string,"summary"?: Json | null,"time_limit_ms": number
                  }
                  Update: {
                    "closed_at"?: string | null,"correct_choice"?: number | null,"ends_at"?: string | null,"game_id"?: string,"id"?: string,"intro_at"?: string | null,"option_order"?: (number)[],"question_id"?: string,"revealed_at"?: string | null,"round_no"?: number,"status"?: string,"summary"?: Json | null,"time_limit_ms"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "rounds_game_id_fkey"
      columns: ["game_id"]
isOneToOne: false
      referencedRelation: "games"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rounds_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "account_create":
{ Args: { "p_birth_year": number,"p_country": string,"p_display_name": string,"p_purpose": string,"p_user_id": string }; Returns: undefined
                           },
"account_delete":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"account_load":
{ Args: { "p_user_id": string }; Returns: Json
                           },
"account_rename":
{ Args: { "p_display_name": string,"p_user_id": string }; Returns: undefined
                           },
"add_late_player":
{ Args: { "p_first_round_no": number,"p_game_id": string,"p_player_id": string,"p_rank": number }; Returns: undefined
                           },
"advance_round":
{ Args: { "p_room_id": string,"p_user_id": string }; Returns: Json
                           },
"apply_round_result":
{ Args: { "p_answer_count": number,"p_latest_received_at": number,"p_outcome": Json,"p_round_id": string,"p_user_id": string }; Returns: Json
                           },
"create_room":
{ Args: { "p_avatar": Json,"p_nickname": string,"p_nickname_key": string,"p_settings": Json,"p_solo"?: boolean,"p_user_id": string }; Returns: Json
                           },
"daily_apply_answer":
{ Args: { "p_attempt_id": string,"p_position": number,"p_scored": Json,"p_user_id": string }; Returns: Json
                           },
"daily_finish":
{ Args: { "p_attempt_id": string,"p_streak": Json,"p_user_id": string }; Returns: Json
                           },
"daily_home_extras":
{ Args: { "p_date": string }; Returns: Json
                           },
"daily_load_attempt":
{ Args: { "p_attempt_id": string,"p_user_id": string }; Returns: Json
                           },
"daily_load_day":
{ Args: { "p_date": string,"p_user_id": string }; Returns: Json
                           },
"daily_load_player":
{ Args: { "p_user_id": string }; Returns: Json
                           },
"daily_load_score":
{ Args: { "p_attempt_id": string,"p_position": number,"p_user_id": string }; Returns: Json
                           },
"daily_mix_candidates":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"daily_note":
{ Args: { "p_attempt_id": string,"p_position": number,"p_type": string,"p_user_id": string }; Returns: undefined
                           },
"daily_open_question":
{ Args: { "p_attempt_id": string,"p_position": number,"p_user_id": string }; Returns: Json
                           },
"daily_review":
{ Args: { "p_attempt_id": string,"p_user_id": string }; Returns: Json
                           },
"daily_schedule_mix":
{ Args: { "p_date": string,"p_rounds": Json,"p_ruleset_version": number }; Returns: boolean
                           },
"daily_shared":
{ Args: { "p_attempt_id": string,"p_method": string,"p_user_id": string }; Returns: undefined
                           },
"daily_start":
{ Args: { "p_date": string,"p_kind": string,"p_user_id": string,"p_zone": string,"p_zone_date": string }; Returns: Json
                           },
"daily_submit_answer":
{ Args: { "p_attempt_id": string,"p_choice": number,"p_position": number,"p_user_id": string }; Returns: Json
                           },
"daily_theme":
{ Args: { "p_date": string }; Returns: string
                           },
"discard_guest":
{ Args: { "p_user_id": string }; Returns: boolean
                           },
"get_room_snapshot":
{ Args: { "p_code": string }; Returns: Json
                           },
"get_round_question":
{ Args: { "p_round_id": string }; Returns: Json
                           },
"heartbeat":
{ Args: { "p_room_id": string }; Returns: number
                           },
"hit_rate_limit":
{ Args: { "p_key": string,"p_limit": number,"p_window_seconds": number }; Returns: boolean
                           },
"is_room_member":
{ Args: { "p_room_id": string }; Returns: boolean
                           },
"join_mailing_list":
{ Args: { "p_consent_version": string,"p_country": string,"p_email": string,"p_source": string,"p_website": string }; Returns: undefined
                           },
"join_room":
{ Args: { "p_avatar": Json,"p_code": string,"p_nickname": string,"p_nickname_key": string,"p_user_id": string }; Returns: Json
                           },
"leave_room":
{ Args: { "p_room_id": string,"p_user_id": string }; Returns: undefined
                           },
"load_game_start":
{ Args: { "p_room_id": string,"p_user_id": string }; Returns: Json
                           },
"load_round_for_close":
{ Args: { "p_round_id": string,"p_user_id": string }; Returns: Json
                           },
"move_redeem":
{ Args: { "p_code_hash": string,"p_user_id": string }; Returns: Json
                           },
"move_start":
{ Args: { "p_code_hash": string,"p_take_back_hash": string,"p_token": string,"p_user_id": string }; Returns: string
                           },
"move_status":
{ Args: { "p_take_back_hash": string }; Returns: string
                           },
"move_take_back":
{ Args: { "p_take_back_hash": string }; Returns: Json
                           },
"remove_player":
{ Args: { "p_player_id": string,"p_room_id": string,"p_user_id": string }; Returns: undefined
                           },
"report_question":
{ Args: { "p_attempt_id"?: string,"p_position"?: number,"p_reason": string,"p_round_id"?: string,"p_user_id": string }; Returns: undefined
                           },
"start_game":
{ Args: { "p_plan": Json,"p_room_id": string,"p_user_id": string }; Returns: Json
                           },
"submit_answer":
{ Args: { "p_choice": number,"p_round_id": string,"p_user_id": string }; Returns: Json
                           },
"submit_feedback":
{ Args: { "p_fun": number,"p_game_id": string,"p_moment": string,"p_play_again": boolean,"p_user_id": string }; Returns: undefined
                           },
"transfer_host_if_absent":
{ Args: { "p_room_id": string,"p_user_id": string }; Returns: boolean
                           },
"update_settings":
{ Args: { "p_room_id": string,"p_settings": Json,"p_user_id": string }; Returns: number
                           },
"vote_rematch":
{ Args: { "p_room_id": string,"p_user_id": string }; Returns: number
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
  "public": {
          Enums: {
            
          }
        }
} as const
