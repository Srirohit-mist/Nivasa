import { createClient } from '@supabase/supabase-js';

// The anon key is a public browser key (protected by Row Level Security).
const DEFAULT_URL = 'https://ufrmvkurirtkcainjens.supabase.co';
const DEFAULT_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVmcm12a3VyaXJ0a2NhaW5qZW5zIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIxNzY3MzUsImV4cCI6MjEwNzc1MjczNX0.mGNJ_OAlsP2TM851L4MjoAdQ-hHz9ozoUCgQTAmU_xQ';

export const SUPA_URL = import.meta.env.VITE_SUPABASE_URL || DEFAULT_URL;
export const SUPA_ANON = import.meta.env.VITE_SUPABASE_ANON || DEFAULT_ANON;
export const sb = createClient(SUPA_URL, SUPA_ANON);
