import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class SupabaseService {
  readonly client: SupabaseClient;

  constructor() {
    this.client = createClient(environment.supabaseUrl, environment.supabasePublishableKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true
      }
    });
  }

  isConfigured(): boolean {
    return Boolean(
      environment.supabaseUrl &&
      environment.supabasePublishableKey &&
      !environment.supabaseUrl.includes('your-project-ref') &&
      environment.supabasePublishableKey !== 'YOUR_SUPABASE_PUBLISHABLE_KEY'
    );
  }
}
