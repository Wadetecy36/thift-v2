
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
            "addresses": {
                  Row: {
                    "address": string,"created_at": string,"id": string,"instructions": string | null,"is_default": boolean,"label": string,"location": string,"phone": string,"recipient_name": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"created_at"?: string,"id"?: string,"instructions"?: string | null,"is_default"?: boolean,"label"?: string,"location": string,"phone": string,"recipient_name": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "address"?: string,"created_at"?: string,"id"?: string,"instructions"?: string | null,"is_default"?: boolean,"label"?: string,"location"?: string,"phone"?: string,"recipient_name"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "addresses_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"admin_users": {
                  Row: {
                    "created_at": string,"firebase_uid": string,"is_active": boolean,"notes": string | null,"role": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"firebase_uid": string,"is_active"?: boolean,"notes"?: string | null,"role"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"firebase_uid"?: string,"is_active"?: boolean,"notes"?: string | null,"role"?: string,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"categories": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name": string,"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"conversation_messages": {
                  Row: {
                    "body": string,"conversation_id": string,"created_at": string,"direction": string,"external_message_id": string | null,"id": string,"metadata": NonNullable<Json>,"sender_jid": string | null,"sent_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"conversation_id": string,"created_at"?: string,"direction": string,"external_message_id"?: string | null,"id"?: string,"metadata"?: NonNullable<Json>,"sender_jid"?: string | null,"sent_at"?: string
                  }
                  Update: {
                    "body"?: string,"conversation_id"?: string,"created_at"?: string,"direction"?: string,"external_message_id"?: string | null,"id"?: string,"metadata"?: NonNullable<Json>,"sender_jid"?: string | null,"sent_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversation_messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "customer_conversations"
      referencedColumns: ["id"]
    }
                  ]
                },"customer_conversations": {
                  Row: {
                    "channel": string,"created_at": string,"customer_jid": string,"customer_name": string | null,"customer_phone": string | null,"id": string,"last_message_at": string | null,"listing_id": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "channel"?: string,"created_at"?: string,"customer_jid": string,"customer_name"?: string | null,"customer_phone"?: string | null,"id"?: string,"last_message_at"?: string | null,"listing_id"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "channel"?: string,"created_at"?: string,"customer_jid"?: string,"customer_name"?: string | null,"customer_phone"?: string | null,"id"?: string,"last_message_at"?: string | null,"listing_id"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_conversations_listing_id_fkey"
      columns: ["listing_id"]
isOneToOne: false
      referencedRelation: "listings"
      referencedColumns: ["id"]
    }
                  ]
                },"favorites": {
                  Row: {
                    "created_at": string,"listing_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"listing_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"listing_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "favorites_listing_id_fkey"
      columns: ["listing_id"]
isOneToOne: false
      referencedRelation: "listings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "favorites_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"listing_costs": {
                  Row: {
                    "acquisition_cost_pesewas": number,"cleaning_repair_cost_pesewas": number,"created_at": string,"currency": string,"listing_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "acquisition_cost_pesewas"?: number,"cleaning_repair_cost_pesewas"?: number,"created_at"?: string,"currency"?: string,"listing_id": string,"updated_at"?: string
                  }
                  Update: {
                    "acquisition_cost_pesewas"?: number,"cleaning_repair_cost_pesewas"?: number,"created_at"?: string,"currency"?: string,"listing_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "listing_costs_listing_id_fkey"
      columns: ["listing_id"]
isOneToOne: true
      referencedRelation: "listings"
      referencedColumns: ["id"]
    }
                  ]
                },"listing_images": {
                  Row: {
                    "created_at": string,"id": string,"listing_id": string,"position": number,"storage_path": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"listing_id": string,"position"?: number,"storage_path": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"listing_id"?: string,"position"?: number,"storage_path"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "listing_images_listing_id_fkey"
      columns: ["listing_id"]
isOneToOne: false
      referencedRelation: "listings"
      referencedColumns: ["id"]
    }
                  ]
                },"listings": {
                  Row: {
                    "brand": string,"category_id": string,"condition": string,"created_at": string,"currency": string,"defects": string | null,"delivery_option": string,"description": string,"garment_art": NonNullable<Json>,"gender": string,"id": string,"location": string,"negotiable": boolean,"previous_price_pesewas": number | null,"price_pesewas": number,"seller_id": string,"size": string,"status": string,"stock": number,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand"?: string,"category_id": string,"condition": string,"created_at"?: string,"currency"?: string,"defects"?: string | null,"delivery_option": string,"description": string,"garment_art"?: NonNullable<Json>,"gender": string,"id"?: string,"location": string,"negotiable"?: boolean,"previous_price_pesewas"?: number | null,"price_pesewas": number,"seller_id": string,"size": string,"status"?: string,"stock"?: number,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "brand"?: string,"category_id"?: string,"condition"?: string,"created_at"?: string,"currency"?: string,"defects"?: string | null,"delivery_option"?: string,"description"?: string,"garment_art"?: NonNullable<Json>,"gender"?: string,"id"?: string,"location"?: string,"negotiable"?: boolean,"previous_price_pesewas"?: number | null,"price_pesewas"?: number,"seller_id"?: string,"size"?: string,"status"?: string,"stock"?: number,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "listings_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "listings_seller_id_fkey"
      columns: ["seller_id"]
isOneToOne: false
      referencedRelation: "seller_profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"marketplace_conversations": {
                  Row: {
                    "buyer_last_read_at": string | null,"buyer_uid": string,"buyer_unread_count": number,"created_at": string,"id": string,"last_message_at": string | null,"last_message_preview": string | null,"last_message_sender_uid": string | null,"listing_id": string,"seller_last_read_at": string | null,"seller_uid": string,"seller_unread_count": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "buyer_last_read_at"?: string | null,"buyer_uid": string,"buyer_unread_count"?: number,"created_at"?: string,"id"?: string,"last_message_at"?: string | null,"last_message_preview"?: string | null,"last_message_sender_uid"?: string | null,"listing_id": string,"seller_last_read_at"?: string | null,"seller_uid": string,"seller_unread_count"?: number,"updated_at"?: string
                  }
                  Update: {
                    "buyer_last_read_at"?: string | null,"buyer_uid"?: string,"buyer_unread_count"?: number,"created_at"?: string,"id"?: string,"last_message_at"?: string | null,"last_message_preview"?: string | null,"last_message_sender_uid"?: string | null,"listing_id"?: string,"seller_last_read_at"?: string | null,"seller_uid"?: string,"seller_unread_count"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "marketplace_conversations_listing_id_fkey"
      columns: ["listing_id"]
isOneToOne: false
      referencedRelation: "listings"
      referencedColumns: ["id"]
    }
                  ]
                },"marketplace_messages": {
                  Row: {
                    "attachment_key": string | null,"attachment_mime": string | null,"attachment_size_bytes": number | null,"attachment_url": string | null,"body": string,"client_message_id": string | null,"conversation_id": string,"created_at": string,"delivered_at": string | null,"id": string,"read_at": string | null,"recipient_uid": string,"sender_uid": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attachment_key"?: string | null,"attachment_mime"?: string | null,"attachment_size_bytes"?: number | null,"attachment_url"?: string | null,"body"?: string,"client_message_id"?: string | null,"conversation_id": string,"created_at"?: string,"delivered_at"?: string | null,"id"?: string,"read_at"?: string | null,"recipient_uid"?: string,"sender_uid": string
                  }
                  Update: {
                    "attachment_key"?: string | null,"attachment_mime"?: string | null,"attachment_size_bytes"?: number | null,"attachment_url"?: string | null,"body"?: string,"client_message_id"?: string | null,"conversation_id"?: string,"created_at"?: string,"delivered_at"?: string | null,"id"?: string,"read_at"?: string | null,"recipient_uid"?: string,"sender_uid"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "marketplace_messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "marketplace_conversations"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_preferences": {
                  Row: {
                    "created_at": string,"essential_transactions": boolean,"marketing_emails": boolean,"offer_updates": boolean,"order_updates": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"essential_transactions"?: boolean,"marketing_emails"?: boolean,"offer_updates"?: boolean,"order_updates"?: boolean,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"essential_transactions"?: boolean,"marketing_emails"?: boolean,"offer_updates"?: boolean,"order_updates"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "created_at": string,"dedupe_key": string | null,"entity_id": string,"entity_ref": string | null,"entity_type": string,"id": string,"is_read": boolean,"listing_id": string | null,"message": string,"offer_id": string | null,"order_id": string | null,"read_at": string | null,"recipient_role": string,"recipient_uid": string,"title": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"dedupe_key"?: string | null,"entity_id": string,"entity_ref"?: string | null,"entity_type": string,"id"?: string,"is_read"?: boolean,"listing_id"?: string | null,"message": string,"offer_id"?: string | null,"order_id"?: string | null,"read_at"?: string | null,"recipient_role": string,"recipient_uid": string,"title": string,"type": string
                  }
                  Update: {
                    "created_at"?: string,"dedupe_key"?: string | null,"entity_id"?: string,"entity_ref"?: string | null,"entity_type": string,"id"?: string,"is_read"?: boolean,"listing_id"?: string | null,"message"?: string,"offer_id"?: string | null,"order_id"?: string | null,"read_at"?: string | null,"recipient_role"?: string,"recipient_uid"?: string,"title"?: string,"type": string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_listing_id_fkey"
      columns: ["listing_id"]
isOneToOne: false
      referencedRelation: "listings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_offer_id_fkey"
      columns: ["offer_id"]
isOneToOne: false
      referencedRelation: "offers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"offer_events": {
                  Row: {
                    "action": string,"actor": string,"actor_uid": string,"amount_pesewas": number,"created_at": string,"id": string,"message": string | null,"offer_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor": string,"actor_uid": string,"amount_pesewas": number,"created_at"?: string,"id"?: string,"message"?: string | null,"offer_id": string
                  }
                  Update: {
                    "action"?: string,"actor"?: string,"actor_uid"?: string,"amount_pesewas"?: number,"created_at"?: string,"id"?: string,"message"?: string | null,"offer_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "offer_events_offer_id_fkey"
      columns: ["offer_id"]
isOneToOne: false
      referencedRelation: "offers"
      referencedColumns: ["id"]
    }
                  ]
                },"offers": {
                  Row: {
                    "agreed_price_pesewas": number | null,"asking_price_pesewas": number,"buyer_name": string,"buyer_uid": string,"consumed_by_order_id": string | null,"consumed_by_order_ref": string | null,"created_at": string,"current_proposed_price_pesewas": number,"id": string,"last_action_by": string,"listing_id": string,"listing_title": string,"seller_uid": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agreed_price_pesewas"?: number | null,"asking_price_pesewas": number,"buyer_name": string,"buyer_uid": string,"consumed_by_order_id"?: string | null,"consumed_by_order_ref"?: string | null,"created_at"?: string,"current_proposed_price_pesewas": number,"id"?: string,"last_action_by": string,"listing_id": string,"listing_title": string,"seller_uid": string,"status": string,"updated_at"?: string
                  }
                  Update: {
                    "agreed_price_pesewas"?: number | null,"asking_price_pesewas"?: number,"buyer_name"?: string,"buyer_uid"?: string,"consumed_by_order_id"?: string | null,"consumed_by_order_ref"?: string | null,"created_at"?: string,"current_proposed_price_pesewas"?: number,"id"?: string,"last_action_by"?: string,"listing_id"?: string,"listing_title"?: string,"seller_uid"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "offers_consumed_by_order_id_fkey"
      columns: ["consumed_by_order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "offers_listing_id_fkey"
      columns: ["listing_id"]
isOneToOne: false
      referencedRelation: "listings"
      referencedColumns: ["id"]
    }
                  ]
                },"order_item_status_events": {
                  Row: {
                    "actor_type": string,"actor_uid": string,"created_at": string,"from_status": string | null,"id": string,"order_id": string,"order_item_id": string,"to_status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_type": string,"actor_uid": string,"created_at"?: string,"from_status"?: string | null,"id"?: string,"order_id": string,"order_item_id": string,"to_status": string
                  }
                  Update: {
                    "actor_type"?: string,"actor_uid"?: string,"created_at"?: string,"from_status"?: string | null,"id"?: string,"order_id"?: string,"order_item_id"?: string,"to_status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_item_status_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_item_status_events_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "created_at": string,"fulfillment_status": string,"id": string,"line_total_pesewas": number,"listing_id": string | null,"offer_id": string | null,"order_id": string,"product_image_reference": string | null,"product_name": string,"quantity": number,"seller_uid": string,"unit_price_pesewas": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"fulfillment_status"?: string,"id"?: string,"line_total_pesewas": number,"listing_id"?: string | null,"offer_id"?: string | null,"order_id": string,"product_image_reference"?: string | null,"product_name": string,"quantity": number,"seller_uid": string,"unit_price_pesewas": number
                  }
                  Update: {
                    "created_at"?: string,"fulfillment_status"?: string,"id"?: string,"line_total_pesewas"?: number,"listing_id"?: string | null,"offer_id"?: string | null,"order_id"?: string,"product_image_reference"?: string | null,"product_name"?: string,"quantity"?: number,"seller_uid"?: string,"unit_price_pesewas"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_listing_id_fkey"
      columns: ["listing_id"]
isOneToOne: false
      referencedRelation: "listings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_offer_id_fkey"
      columns: ["offer_id"]
isOneToOne: false
      referencedRelation: "offers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_status_events": {
                  Row: {
                    "actor_type": string,"actor_uid": string,"created_at": string,"from_status": string | null,"id": string,"order_id": string,"to_status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_type": string,"actor_uid": string,"created_at"?: string,"from_status"?: string | null,"id"?: string,"order_id": string,"to_status": string
                  }
                  Update: {
                    "actor_type"?: string,"actor_uid"?: string,"created_at"?: string,"from_status"?: string | null,"id"?: string,"order_id"?: string,"to_status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_status_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "created_at": string,"customer_name": string,"customer_phone": string,"customer_uid": string,"delivery_address": string,"delivery_fee_pesewas": number,"delivery_instructions": string | null,"delivery_location": string,"id": string,"idempotency_key": string,"order_reference": string,"paid_at": string | null,"payment_method": string,"payment_status": string,"request_fingerprint": Json | null,"status": string,"subtotal_pesewas": number,"total_pesewas": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"customer_name": string,"customer_phone": string,"customer_uid": string,"delivery_address": string,"delivery_fee_pesewas": number,"delivery_instructions"?: string | null,"delivery_location": string,"id"?: string,"idempotency_key": string,"order_reference": string,"paid_at"?: string | null,"payment_method"?: string,"payment_status"?: string,"request_fingerprint"?: Json | null,"status"?: string,"subtotal_pesewas": number,"total_pesewas": number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"customer_name"?: string,"customer_phone"?: string,"customer_uid"?: string,"delivery_address"?: string,"delivery_fee_pesewas"?: number,"delivery_instructions"?: string | null,"delivery_location"?: string,"id"?: string,"idempotency_key"?: string,"order_reference"?: string,"paid_at"?: string | null,"payment_method"?: string,"payment_status"?: string,"request_fingerprint"?: Json | null,"status"?: string,"subtotal_pesewas"?: number,"total_pesewas"?: number,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"bio": string | null,"created_at": string,"default_location": string | null,"email": string | null,"full_name": string,"id": string,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"bio"?: string | null,"created_at"?: string,"default_location"?: string | null,"email"?: string | null,"full_name": string,"id": string,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"bio"?: string | null,"created_at"?: string,"default_location"?: string | null,"email"?: string | null,"full_name"?: string,"id"?: string,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"seller_profiles": {
                  Row: {
                    "bio": string | null,"created_at": string,"location": string,"shop_name": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bio"?: string | null,"created_at"?: string,"location": string,"shop_name": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "bio"?: string | null,"created_at"?: string,"location"?: string,"shop_name"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "seller_profiles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_listing_offer":
{ Args: { "p_message"?: string | null,"p_offer_id": string }; Returns: {
              "agreed_price_pesewas": number | null,
"asking_price_pesewas": number,
"buyer_name": string,
"buyer_uid": string,
"consumed_by_order_id": string | null,
"consumed_by_order_ref": string | null,
"created_at": string,
"current_proposed_price_pesewas": number,
"id": string,
"last_action_by": string,
"listing_id": string,
"listing_title": string,
"seller_uid": string,
"status": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "offers"
        isOneToOne: true
        isSetofReturn: false
      } },
"can_read_order":
{ Args: { "target_order_id": string }; Returns: boolean
                           },
"can_read_order_item":
{ Args: { "target_order_id": string,"target_seller_uid": string }; Returns: boolean
                           },
"can_read_order_item_status_event":
{ Args: { "target_order_item_id": string }; Returns: boolean
                           },
"clear_notifications":
{ Args: { "p_read_only"?: boolean }; Returns: number
                           },
"close_listing_offer":
{ Args: { "p_action": string,"p_message"?: string | null,"p_offer_id": string }; Returns: {
              "agreed_price_pesewas": number | null,
"asking_price_pesewas": number,
"buyer_name": string,
"buyer_uid": string,
"consumed_by_order_id": string | null,
"consumed_by_order_ref": string | null,
"created_at": string,
"current_proposed_price_pesewas": number,
"id": string,
"last_action_by": string,
"listing_id": string,
"listing_title": string,
"seller_uid": string,
"status": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "offers"
        isOneToOne: true
        isSetofReturn: false
      } },
"counter_listing_offer":
{ Args: { "p_amount_pesewas": number,"p_message"?: string | null,"p_offer_id": string }; Returns: {
              "agreed_price_pesewas": number | null,
"asking_price_pesewas": number,
"buyer_name": string,
"buyer_uid": string,
"consumed_by_order_id": string | null,
"consumed_by_order_ref": string | null,
"created_at": string,
"current_proposed_price_pesewas": number,
"id": string,
"last_action_by": string,
"listing_id": string,
"listing_title": string,
"seller_uid": string,
"status": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "offers"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_listing_offer":
{ Args: { "p_amount_pesewas": number,"p_listing_id": string,"p_message"?: string | null }; Returns: {
              "agreed_price_pesewas": number | null,
"asking_price_pesewas": number,
"buyer_name": string,
"buyer_uid": string,
"consumed_by_order_id": string | null,
"consumed_by_order_ref": string | null,
"created_at": string,
"current_proposed_price_pesewas": number,
"id": string,
"last_action_by": string,
"listing_id": string,
"listing_title": string,
"seller_uid": string,
"status": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "offers"
        isOneToOne: true
        isSetofReturn: false
      } },
"ack_marketplace_messages_delivered":
{ Args: { "p_conversation_id": string }; Returns: number
                           },
"get_or_create_marketplace_conversation":
{ Args: { "p_listing_id": string }; Returns: {
              "buyer_last_read_at": string | null,
"buyer_uid": string,
"buyer_unread_count": number,
"created_at": string,
"id": string,
"last_message_at": string | null,
"last_message_preview": string | null,
"last_message_sender_uid": string | null,
"listing_id": string,
"seller_last_read_at": string | null,
"seller_uid": string,
"seller_unread_count": number,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "marketplace_conversations"
        isOneToOne: true
        isSetofReturn: false
      } },
"get_reserved_listing_ids":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"get_unread_marketplace_message_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"is_thrifted_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_thrifted_firebase_jwt":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"mark_all_notifications_read":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"mark_marketplace_messages_read":
{ Args: { "p_conversation_id": string }; Returns: number
                           },
"mark_notification_read":
{ Args: { "p_notification_id": string }; Returns: {
              "created_at": string,
"dedupe_key": string | null,
"entity_id": string,
"entity_ref": string | null,
"entity_type": string,
"id": string,
"is_read": boolean,
"listing_id": string | null,
"message": string,
"offer_id": string | null,
"order_id": string | null,
"read_at": string | null,
"recipient_role": string,
"recipient_uid": string,
"title": string,
"type": string
            }
                          SetofOptions: {
        from: "*"
        to: "notifications"
        isOneToOne: true
        isSetofReturn: false
      } },
"place_cod_order":
{ Args: { "p_customer_name": string,"p_customer_phone": string,"p_delivery_address": string,"p_delivery_instructions": string,"p_delivery_location": string,"p_idempotency_key": string,"p_items": Json }; Returns: {
              "created_at": string,
"customer_name": string,
"customer_phone": string,
"customer_uid": string,
"delivery_address": string,
"delivery_fee_pesewas": number,
"delivery_instructions": string | null,
"delivery_location": string,
"id": string,
"idempotency_key": string,
"order_reference": string,
"paid_at": string | null,
"payment_method": string,
"payment_status": string,
"request_fingerprint": Json | null,
"status": string,
"subtotal_pesewas": number,
"total_pesewas": number,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"transition_order_status":
{ Args: { "p_cod_collected"?: boolean,"p_next_status": string,"p_order_id": string }; Returns: {
              "created_at": string,
"customer_name": string,
"customer_phone": string,
"customer_uid": string,
"delivery_address": string,
"delivery_fee_pesewas": number,
"delivery_instructions": string | null,
"delivery_location": string,
"id": string,
"idempotency_key": string,
"order_reference": string,
"paid_at": string | null,
"payment_method": string,
"payment_status": string,
"request_fingerprint": Json | null,
"status": string,
"subtotal_pesewas": number,
"total_pesewas": number,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"transition_seller_order_items":
{ Args: { "p_next_status": string,"p_order_id": string }; Returns: {
              "created_at": string,
"customer_name": string,
"customer_phone": string,
"customer_uid": string,
"delivery_address": string,
"delivery_fee_pesewas": number,
"delivery_instructions": string | null,
"delivery_location": string,
"id": string,
"idempotency_key": string,
"order_reference": string,
"paid_at": string | null,
"payment_method": string,
"payment_status": string,
"request_fingerprint": Json | null,
"status": string,
"subtotal_pesewas": number,
"total_pesewas": number,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } }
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
