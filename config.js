// Kemet site configuration. The Supabase values below are the public
// project URL and the public anon key (safe in the browser: every table is
// protected by row level security). Never put the service_role key here.
window.APP_CONFIG = {
  BRAND: "Kemet",
  TAGLINE_EN: "Egypt, planned and booked in one place",
  TURNSTILE_SITE_KEY: "0x4AAAAAAGXgxQd8uZoiAM8A",
  // The Laravel API that now serves the site. Leave SUPABASE_* below while the old
  // backend is still live; the API client only reads API_URL.
  API_URL: "https://kemet-api.onrender.com",
  SUPABASE_URL: "https://rgkywoyykgfdgqlagums.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJna3l3b3l5a2dmZGdxbGFndW1zIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MjQ3MDYsImV4cCI6MjExMTQwMDcwNn0.I8JaR8CELXrtTGXj1gyNGOxNc9msYWFjS6XTtQm4JO0"
};
