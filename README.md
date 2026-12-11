# Dekizone: The Final Battle — *Prends le trône. Garde-le.*

> © 2026 lenouarrr18-cell — Tous droits réservés. Jeu créé et détenu par lenouarrr18-cell. Voir [LICENSE](LICENSE).

Shooter multijoueur gratuit **PC / Android / iPhone**, directement dans le navigateur, dans l'esprit
de Call of Duty et Fortnite, autour d'une mécanique originale : **la Seigneurie**.

> Reste seul au centre de la forteresse pour prendre le trône et devenir **Seigneur**.
> Tu gagnes du tribut chaque seconde… mais tout le monde voit ta couronne.
> Tuer le Seigneur = **Régicide**. Premier à 150 de tribut : victoire.

## Jouer
- 🚀 Mettre en ligne et inviter ses potes : [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md)
- 💻 En local : `npm install && npm run dev` puis http://localhost:3000

**PC** : ZQSD/WASD · souris · clic gauche tir · clic droit visée · Maj sprint · Espace saut · R recharger · G grenade · 1/2/3 armes · F/V pouvoirs du Seigneur · Tab scores
**Mobile** : joystick à gauche, glisser à droite pour viser, boutons FEU / visée / saut / recharger / arme

## Ce qui marche déjà (v0.1)
- Monde 3D : forteresse avec chemin de ronde, ville, couverts. Tout est généré en code, aucun fichier lourd.
- Multijoueur en temps réel avec salles privées (lien d'invitation)
- Serveur qui a le dernier mot sur les dégâts, avec compensation de la latence pour que les tirs restent justes
- 2 armes : fusil d'assaut AR-7 « Lame » et sniper « Lance du Roi » (avec lunette)
- La Seigneurie : capture du trône, tribut, Régicide, bannières aux couleurs du Seigneur
- Bots qui complètent les salles, prennent le trône et chassent le Seigneur
- Commandes tactiles, installable sur l'écran d'accueil (PWA)

## Nouveautés v0.2 — « Le Pouvoir du Seigneur »
- 👑 Pouvoirs du Seigneur : **☄ Frappe royale** (4 obus là où tu vises, recharge 25 s) et **📡 Radar du roi** (ennemis révélés 6 s, recharge 20 s)
- 💣 Grenades (2 par vie, rebondissent sur les murs)
- 🔫 3ᵉ arme : pistolet-mitrailleur **Guêpe-9** (touche 3)
- 🗺️ Minicarte : les ennemis qui tirent apparaissent en rouge, la couronne du Seigneur est toujours visible
- 🔴 Indicateur de direction des dégâts, tremblement de l'écran près des explosions
- 📱 Aide à la visée au tactile, bots moins précis à longue distance
- 🇪🇺 Serveur en Europe (Francfort) pour réduire le ping

## Nouveautés v0.3 — « Escouades & progression »

- **3 modes** choisis au menu par celui qui crée la salle : 🤝 *Potes contre bots* (toute la bande ensemble face à une armée de bots qui grossit avec le nombre de joueurs), ⚔️ *Équipes* (Or contre Sang, tribut cumulé, 300 pour gagner), 👑 *Chacun pour soi*.
- **Coéquipiers** : pas de tir ami, noms visibles à travers les murs, toujours sur la minicarte ; plusieurs coéquipiers sur le trône le capturent plus vite.
- **Communication rapide** : `C` (ou 💬) pour 6 messages prédéfinis, `B` (ou 📍) pour poser un repère visible par l'équipe.
- **Progression** : XP (élimination, tête, régicide, couronne, victoire), niveaux et titres de Recrue à Roi, niveau affiché à côté du nom, bilan d'XP en fin de manche. Sauvegardé dans le navigateur.

## Nouveautés v0.4 — « Dekizone »

- **Nouveau nom** : *Dekizone: The Final Battle*, avec la mention de droits de l'auteur dans le jeu, le code et le fichier [LICENSE](LICENSE).
- **2e carte : Citadelle des Neiges** (neige qui tombe, ville plus dense, plus de couverts). Les cartes changent à chaque manche.
- **8 skins** à débloquer avec le niveau : Béret (2), Cagoule (4), Plumet (6), Cape (10), Crâne (15), Épaulettes d'or (20), Armure royale (30). Tout le monde voit ton skin.
- **Défis du jour** : 3 défis par jour, les mêmes pour tous, qui rapportent de l'XP en plus.
- **Code de sauvegarde** : copie ton code et colle-le sur un autre appareil pour retrouver ta progression.

## Nouveautés v0.5 — « Dekizone: The Final Battle »

- **Nouveau nom** : *Dekizone: The Final Battle*.
- **Comptes joueurs** (pseudo + mot de passe, sans e-mail) : niveau, skins et défis gardés sur tous les appareils. L'XP des comptes est calculée **par le serveur** (impossible de tricher en modifiant son navigateur). Mots de passe chiffrés (scrypt), limite d'essais contre le piratage.
- **Classement mondial** des 50 meilleurs joueurs.
- **Amis** : ajoute tes potes par pseudo ; quand vous vous êtes ajoutés tous les deux, tu vois s'ils jouent et tu les **rejoins en un clic**.
- **Musique** générée en direct (thème du menu, musique de bataille qui s'intensifie au trône) et **bruits de pas** à gauche/droite pour entendre les ennemis approcher. Réglages de volume au menu.
- Base de données : PostgreSQL via la variable `DATABASE_URL` (voir [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md)), sinon fichier temporaire.

## Nouveautés v0.6 — « The Final Battle » (Battle Royale)

- **Nouveau mode 🪂 The Final Battle** : 10 combattants (les places vides sont prises par des bots), tout le monde commence avec une simple Guêpe-9.
- **La zone se resserre** en 5 phases (cercle bleu ; la prochaine zone est en pointillés blancs sur la mini-carte). Hors de la zone, tu perds de la vie, de plus en plus vite.
- **Butin au sol** : fusil, sniper, trousses de soin (+50 PV) et grenades (4 max). Il suffit de marcher dessus.
- **Pas de réapparition** : une fois éliminé, tu regardes la fin de la partie (clic ou tap pour changer de joueur). Si tu arrives après le début, tu regardes la partie en cours et tu joues à la suivante.
- **Le dernier survivant est couronné.** XP : victoire +400, top 3 +150. Deux nouveaux défis du jour : « Gagne une Final Battle » et « Finis 2 fois dans le top 3 ».

## Droits et licences

Le jeu est la propriété de lenouarrr18-cell (voir [LICENSE](LICENSE)). Il utilise three.js et ws, sous licence MIT ([THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).

## Architecture
```
client/   le jeu dans le navigateur (Three.js) : rendu, commandes, interface
server/   serveur Node.js + WebSocket : salles, règles, bots
shared/   code commun client/serveur : carte, physique, armes, constantes
docs/     concept du jeu et guide de mise en ligne
```

📄 Vision complète du jeu : [docs/CONCEPT.md](docs/CONCEPT.md)
