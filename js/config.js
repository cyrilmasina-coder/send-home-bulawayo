// Public client config. Only the Supabase *anon/publishable* key may ever go here.
// backend: 'demo'     -> everything runs in this browser (localStorage), no server, no real data.
// backend: 'supabase' -> set supabaseUrl + supabaseAnonKey of the DEDICATED Send Home project.
export const CONFIG = {
  backend: 'demo',
  supabaseUrl: '',
  supabaseAnonKey: '',
  // Payments: 'test' = clearly marked placeholder, no money moves.
  // Live Stripe Checkout needs a server-side function holding the secret key (see README).
  payments: 'test',
};
