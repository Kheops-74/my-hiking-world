/* Réglages de la synchronisation My Hiking World.
   L'adresse et la clé "publishable" sont PUBLIQUES par conception : la sécurité repose sur les règles
   d'accès (RLS) de la base, chaque utilisateur ne voit que ses propres données.
   NE JAMAIS mettre ici une clé "secret" ou "service_role". */
window.RANDO_CONFIG = {
  SUPABASE_URL: "https://bmonycaepioiduxgqsad.supabase.co",
  SUPABASE_KEY: "sb_publishable_7D5HjlDo_3cZ10bMgrNMTA_g77spc-I",
  // Identifiant (public) de l'application Strava : strava.com/settings/api. Le « secret client » n'est JAMAIS ici (il est dans Supabase).
  STRAVA_CLIENT_ID: ""
};
