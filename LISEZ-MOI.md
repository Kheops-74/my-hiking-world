# My Hiking World v4 — mise en place pas à pas

## A. Tester tout de suite (sans Supabase)
1. Décompresse le dossier `my-hiking-world`.
2. Mets-le en ligne sur Netlify (glisser-déposer du DOSSIER ENTIER sur https://app.netlify.com/drop, ou dans ton site > Deploys > glisser le dossier). Il faut tout le dossier (index.html, config.js, sw.js, manifest.json, les logos, le dossier vendor).
3. Ouvre l'adresse Netlify. L'appli doit s'afficher et reprendre automatiquement tes anciennes données du navigateur (si c'est le même navigateur et la même adresse qu'avant). Fais un Export JSON par sécurité (Données > Exporter).

## B. Activer la synchronisation (Supabase)
1. Va sur https://supabase.com > Sign in > New project (gratuit). Choisis un nom, un mot de passe de base de données (garde-le), une région proche (Europe).
2. Menu de gauche **SQL Editor** > New query : colle le contenu de `supabase-setup.sql` > Run. Message "Success".
3. Menu **Project Settings > API** : note « Project URL » et la clé « publishable » (commence par sb_publishable_ ; sinon « anon public »). Ne copie JAMAIS la clé « secret » / « service_role ».
4. Menu **Authentication > URL Configuration** : dans « Site URL » mets l'adresse Netlify de ton appli, et ajoute-la aussi dans « Redirect URLs ».
5. Ouvre `config.js` avec le Bloc-notes et colle l'URL et la clé entre les guillemets. Enregistre.
6. Redéploie le dossier sur Netlify (glisser-déposer).
7. Dans l'appli : bouton **Compte** > saisis ton e-mail > clique le lien reçu. L'appli te demandera de confirmer l'envoi de tes données locales vers le cloud (première fois).
8. Sur le téléphone : ouvre l'adresse, Compte, même e-mail, lien reçu. Tes données apparaissent.
9. Quand tu t'es connecté une fois : dans Supabase > Authentication > Sign In / Providers, désactive « Allow new users to sign up » pour que personne d'autre ne puisse créer de compte.

## C. Installer sur le téléphone
- Android (Chrome) : menu ⋮ > « Installer l'application » / « Ajouter à l'écran d'accueil ».
- iPhone (Safari) : bouton Partager > « Sur l'écran d'accueil ».

## Règles de synchro
- Chaque modification est enregistrée sur l'appareil, puis envoyée au cloud 1,5 s plus tard.
- À l'ouverture de l'appli, elle compare avec le cloud. Si les deux ont changé, elle propose : Fusionner (conseillé), Garder le cloud, Garder l'appareil.
- Une copie de sécurité locale est faite avant tout remplacement.

## Repartir de zéro
Données → « Tout effacer (repartir de zéro) » : efface sommets visités, sorties, tracés et photos sur l'appareil
et, si tu es connecté, dans ton compte en ligne (les autres appareils se mettent à jour à leur prochaine synchro).
Une copie reste sur l'appareil : Données → « Restaurer une sauvegarde automatique ».
