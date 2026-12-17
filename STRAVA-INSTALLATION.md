# Import automatique Strava — installation (à faire une seule fois)

Le code est déjà dans l'appli. Il reste 3 réglages, côté Strava puis côté Supabase.
Le « secret » Strava n'est jamais dans le code : il reste dans Supabase.

## 1. Strava : créer l'application
1. Aller sur https://www.strava.com/settings/api (connecté à Strava).
2. Remplir : nom « My Hiking World », catégorie au choix, site web `https://kheops-74.github.io/my-hiking-world/`,
   **Authorization Callback Domain : `kheops-74.github.io`** (sans https://, sans rien après), et une image (logo-192.png du dépôt).
3. Noter l'**identifiant client** (un nombre, public → à donner à Claude) et le **secret client** (à NE PAS donner : il va dans Supabase, étape 3).

## 2. Supabase : créer la table des jetons
Supabase > SQL Editor > New query : coller le bloc « Strava » à la fin de `supabase-setup.sql` > Run.

## 3. Supabase : installer la fonction « strava »
1. Edge Functions > Deploy a new function > Via Editor. Nom : `strava`.
2. Remplacer tout le code par le contenu de `supabase/functions/strava/index.ts` > Deploy.
3. Dans les réglages de la fonction : désactiver **Verify JWT** (la fonction vérifie elle-même la connexion).
4. Edge Functions > Secrets : créer `STRAVA_CLIENT_ID` (l'identifiant) et `STRAVA_CLIENT_SECRET` (le secret client).

## 4. Dans l'appli
Compte (connecté) > bouton **Strava** > « Connecter mon compte Strava » > Autoriser. Ensuite, à chaque lancement,
les nouvelles activités à pied (rando, marche, course, trail…) sont proposées avec leur tracé et leurs photos.

Remarque : une application Strava toute neuve ne peut connecter qu'**un seul** athlète (le propriétaire) tant que Strava n'a pas validé une demande d'extension.
