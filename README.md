# LORDFALL — *Prends le trône. Garde-le.*

Shooter multijoueur gratuit **PC / Android / iPhone**, directement dans le navigateur, dans l'esprit
de Call of Duty et Fortnite, autour d'une mécanique originale : **la Seigneurie**.

> Reste seul au centre de la forteresse pour prendre le trône et devenir **Seigneur**.
> Tu gagnes du tribut chaque seconde… mais tout le monde voit ta couronne.
> Tuer le Seigneur = **Régicide**. Premier à 150 de tribut : victoire.

## Jouer
- 🚀 Mettre en ligne et inviter ses potes : [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md)
- 💻 En local : `npm install && npm run dev` puis http://localhost:3000

**PC** : ZQSD/WASD · souris · clic gauche tir · clic droit visée · Maj sprint · Espace saut · R recharger · 1/2 armes · Tab scores
**Mobile** : joystick à gauche, glisser à droite pour viser, boutons FEU / visée / saut / recharger / arme

## Ce qui marche déjà (v0.1)
- Monde 3D : forteresse avec chemin de ronde, ville, couverts. Tout est généré en code, aucun fichier lourd.
- Multijoueur en temps réel avec salles privées (lien d'invitation)
- Serveur qui a le dernier mot sur les dégâts, avec compensation de la latence pour que les tirs restent justes
- 2 armes : fusil d'assaut AR-7 « Lame » et sniper « Lance du Roi » (avec lunette)
- La Seigneurie : capture du trône, tribut, Régicide, bannières aux couleurs du Seigneur
- Bots qui complètent les salles, prennent le trône et chassent le Seigneur
- Commandes tactiles, installable sur l'écran d'accueil (PWA)

## Architecture
```
client/   le jeu dans le navigateur (Three.js) : rendu, commandes, interface
server/   serveur Node.js + WebSocket : salles, règles, bots
shared/   code commun client/serveur : carte, physique, armes, constantes
docs/     concept du jeu et guide de mise en ligne
```

📄 Vision complète du jeu : [docs/CONCEPT.md](docs/CONCEPT.md)
