# Mettre Dekizone en ligne (gratuit) et jouer avec ses potes

## Option 1 — En ligne pour tout le monde : Render (gratuit, ~10 minutes)

1. Crée un compte sur **https://render.com** (bouton « Sign in with GitHub », c'est le plus simple).
2. Clique sur **New +** → **Blueprint**.
3. Choisis ton dépôt **Warzone-Lord-Duty-calls-you-** et la branche où se trouve le jeu.
   Render lit automatiquement le fichier `render.yaml` : rien à configurer.
4. Clique sur **Apply**. Attends 2–3 minutes : Render te donne une adresse du type
   `https://lordfall-xxxx.onrender.com`.
5. Ouvre l'adresse, clique **Inviter des potes 🔗** et envoie le lien sur WhatsApp, Snap ou Discord.

> ⚠️ Offre gratuite : le serveur s'endort après 15 minutes sans joueur. La première personne
> qui ouvre le lien attend environ 1 minute que ça se réveille, ensuite c'est fluide.
> Quand vous serez nombreux, l'offre payante la moins chère (~7 $/mois) supprime cette attente.

## Option 2 — En local sur ton PC (même Wi-Fi que tes potes)

1. Installe **Node.js** (version LTS) depuis https://nodejs.org
2. Dans le dossier du jeu :
   ```
   npm install
   npm run dev
   ```
3. Ouvre http://localhost:3000 sur ton PC.
4. Pour tes potes sur le même Wi-Fi : trouve l'adresse IP de ton PC (ex. `192.168.1.20`)
   et donne-leur `http://192.168.1.20:3000`.

## Jouer sur téléphone comme une vraie appli

- **iPhone (Safari)** : ouvre le lien → bouton Partager → **Sur l'écran d'accueil**.
- **Android (Chrome)** : ouvre le lien → menu ⋮ → **Ajouter à l'écran d'accueil** / **Installer l'application**.

Le jeu s'ouvre alors en plein écran, en paysage, avec son icône.

## Les salles

Le champ **Salle** du menu fonctionne comme un code de groupe : tous ceux qui tapent le même nom
(ex. `lesfrerots`) jouent ensemble. Le lien d'invitation contient déjà la salle.
Jusqu'à 16 joueurs par salle ; s'il y a moins de 6 joueurs, des bots complètent.

## Comptes joueurs : brancher une base de données gratuite (v0.5)

Sans base de données, les comptes marchent mais **sont effacés à chaque redémarrage** du serveur
gratuit de Render (il s'endort après 15 min sans joueur). Pour les garder pour toujours :

1. Va sur **https://neon.tech** → *Sign up* (gratuit, pas de carte bancaire).
2. Crée un projet (nom : `dekizone`, région : **Europe (Frankfurt)** pour être près du serveur).
3. Sur la page du projet, clique **Connect** et copie la **connection string**. Elle ressemble à :
   `postgresql://utilisateur:motdepasse@ep-xxxx.eu-central-1.aws.neon.tech/neondb?sslmode=require`
   ⚠️ C'est un secret : ne la partage pas et ne la mets pas dans le code.
4. Sur **Render** → ton service → **Environment** → *Add Environment Variable* :
   - Key : `DATABASE_URL`
   - Value : la connection string copiée
5. *Save changes* : Render redémarre le serveur. Dans les **Logs**, tu dois voir
   `Comptes : stockage postgres`. Les tables sont créées toutes seules.

C'est tout : les comptes, le classement mondial et les amis sont maintenant permanents.
