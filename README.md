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

## Nouveautés v0.7 — « Escouades & Seigneurs »

- **Écrans de chargement** : écran de démarrage pendant le téléchargement du jeu, puis écran de chargement à chaque entrée en partie et à chaque changement de carte (nom de la carte, étapes, astuce de jeu).
- **🪖 Final Battle en escouades** : Battle Royale par équipes de 3 (2 ou 4 en salon privé). Tes potes sont automatiquement dans ton escouade. À 0 PV tu tombes **à terre** : rampe vers un coéquipier, il te relève en restant 4 s à côté de toi. Si toute l'escouade est à terre, elle est éliminée.
- **Le trône dans la Final Battle** : celui qui le prend gagne la couronne et les pouvoirs (frappe royale, radar)… mais tout le monde le voit.
- **🔒 Salons privés** : un bouton crée un salon avec un code à 5 caractères. Le **chef du salon** choisit le mode, la carte (ou la rotation), le nombre de bots et la taille des escouades, puis lance la partie. Après chaque manche, retour au salon.
- **🏅 Duel de Seigneurs classé** : 2 contre 2 autour du trône (100 de tribut). Avec un compte, chaque duel fait monter ou descendre ta cote (Elo) : Bronze, Argent, Or, Platine, Diamant, Légende. Saison mensuelle et classement « Duel classé » dans le classement mondial. Contre des bots seulement, la cote bouge beaucoup moins.
- **Nouvelles armes** : fusil à pompe *Tonnerre* (touche 4), pistolet *Dague* (5), lance-roquettes *Bélier* (6, seulement dans la Final Battle). Dans la Final Battle, on commence au pistolet.
- **Armure** à ramasser dans la Final Battle (gilet bleu, +50, encaisse les deux tiers des dégâts).
- **Nouvelle carte : Port de Minuit** (nuit, pluie, conteneurs, lampadaires).
- Nouveaux défis du jour (relever des coéquipiers, gagner des duels, roquettes, fusil à pompe).

## Nouveautés v1.2 — « Moteurs »

- **Premier véhicule : le quad.** 4 quads garés près des points d'apparition sur chaque carte (6 dans la Final Battle), placés là où ils ont le plus de piste dégagée. Ils apparaissent en carrés verts sur la mini-carte quand ils sont libres.
- **Monter / descendre** : touche `E` près d'un quad (bouton 🏍 sur mobile, qui apparaît à côté d'un quad). On ressort à côté du quad, jamais dans un mur.
- **Conduite arcade** : avancer / freiner / reculer avec ZQSD/WASD ou le joystick, braquer à gauche et à droite ; plus on roule vite, moins on braque. Caméra de poursuite qui ne traverse pas les murs, se recentre derrière le quad quand on ne la bouge plus et recule avec la vitesse. Le quad monte les petites marches, glisse le long d'un mur pris de biais et rebondit sur un mur pris de face. Bruit de moteur synthétisé qui monte dans les tours (on entend aussi les quads des autres).
- **Le pilote est assis** sur la selle, mains au guidon (nouvelle animation Blender « drive »). Il ne peut pas tirer, mais sa tête dépasse : on peut le viser.
- **Écrasement** : à plus de 7 m/s, un quad renverse les ennemis (de 65 à 110 dégâts selon la vitesse).
- **On peut le détruire** : 220 points de structure. Les balles l'abîment un peu, les grenades, roquettes et frappes royales beaucoup. Détruit, il **explose** (5 m, jusqu'à 90 dégâts), éjecte son pilote, fume puis réapparaît à son garage au bout de 30 s. Il fume déjà quand il est très abîmé.
- Le serveur reste l'autorité : vitesse maximale contrôlée, position du quad vérifiée, tirs et explosions calculés côté serveur.
- Modèle 3D fait sous Blender (`tools/blender/vehicles.py`, 33 Ko, roues séparées qui tournent et braquent) ; régénérer : `npm run assets:vehicles`.

## Nouveautés v1.1 — « Regards »

- **Vue à la 3ᵉ personne** : touche `P`, bouton 👁 sur mobile, ou case dans *Réglages*. La caméra se place par-dessus l'épaule droite et ne traverse pas les murs. Le tir vise exactement ce qui est sous le réticule, mais part de tes yeux (pas de tir à travers les coins). En visant (clic droit / ◎), on repasse en vue FPS pour la précision et la lunette.
- **Soldats allégés pour les mobiles** : en qualité *Bas* et *Moyen* (le choix automatique sur téléphone), le jeu charge une version du soldat à ~10 000 triangles et textures 1024² (445 Ko au lieu de 938 Ko). *Élevé* et *Ultra* gardent la version détaillée. Changer de catégorie prend effet au lancement suivant.
- **Cape en tissu** : elle part des épaules, passe derrière le sac, s'évase jusqu'aux genoux, se soulève quand on court et ondule à l'arrêt (os dédié animé par le jeu).
- **Killcam** : le point de vue final ne se place plus derrière un mur, il se rapproche du tueur.

## Nouveautés v1.0 — « Visages »

- **Soldats réalistes** : les personnages sont maintenant de vrais humains, créés avec **MakeHuman** (extension MPFB2 pour Blender, données CC0) : vraie morphologie, vrai visage (nez, lèvres, paupières, oreilles, yeux texturés), doigts refermés sur l'arme. La **peau est réaliste** : teint nuancé, rougeurs des joues et du nez, lèvres, cernes, sourcils, barbe de trois jours, cheveux ras et pores en relief, le tout calculé dans Blender (Cycles) puis cuit en textures avec occlusion ambiante. **5 teints de peau**, toujours le même pour un même pseudo.
- **Tenue moulée sur le corps** : treillis camouflé teinté à la couleur de l'équipe, pantalon camouflé, gants, rangers ; gilet tactique, ceinture, col et poignets suivent le corps quand il bouge. Casque moderne, béret, cagoule (qui épouse le visage), plumet, cape, crâne, épaulettes et armure royale ont été refaits pour la nouvelle tête. Environ 15 000 triangles par soldat, textures de 2048² (~0,9 Mo le modèle).
- **Killcam** : quand tu tombes, la caméra s'élève puis file se placer face à ton tueur et tourne autour de lui, avec une carte qui affiche son nom, son arme, la distance du tir, les PV qu'il lui reste et si c'était un tir à la tête.
- Régénérer le soldat : `npm run assets:human` (télécharge Blender 4.2 en module Python, MPFB2 et les yeux MakeHuman au premier lancement ; nécessite Python 3.11). Les armes : `npm run assets:weapons` (Blender 4).

## Nouveautés v0.9 — « Sensations & Volcan »

- **Escalade** : saute en avançant face à un rebord (caisse, muret, conteneur bas, jusqu'à ~2,1 m) pour t'y hisser. Le test vérifie qu'il y a de la place au-dessus.
- **Nouvelle carte : 🌋 Volcan de Cendres** (4ᵉ carte de la rotation, au choix en salon privé) : ciel rougeoyant, sol de cendre, braises qui montent et **coulées de lave** lumineuses. Marcher dedans brûle (14 PV/s, l'armure ne protège pas) ; sauter par-dessus est sans danger. Les coulées apparaissent sur la mini-carte. Bots, butin et apparitions de la Final Battle les évitent.
- **Animations** : course en arrière et **pas chassés** (nouvelle animation Blender), réaction du buste quand un soldat est touché. Les traçantes et un **flash de bouche** partent maintenant du canon de l'arme.
- **Chiffres de dégâts** au-dessus de la cible touchée (jaune pour la tête, rouge quand elle tombe).
- **Bots** : certains s'accroupissent pour tirer de loin.
- **Modèles retouchés** : visages plus détaillés (sourcils, yeux, bouche, barbe), avant-bras en vue FPS qui descendent hors de l'écran.

## Nouveautés v0.8 — « Masterclass »

- **Bots plus justes** : 3 niveaux de difficulté (*Facile*, *Normal*, *Difficile* = l'ancien niveau). Les salons publics sont en *Normal* avec une **aide adaptative** : si les joueurs meurent souvent face aux bots, ceux-ci visent moins bien, réagissent plus lentement et tirent par rafales plus courtes. En salon privé, le chef choisit la difficulté. En simulation, un joueur immobile meurt ~2× moins souvent qu'en v0.7 en *Normal*, ~4× moins en *Facile*.
- **Modèles 3D faits sous Blender** : soldat articulé (squelette, 6 animations : repos, course, accroupi, glissade, à terre, mort) avec les 8 skins en accessoires, et 6 armes détaillées (vue FPS avec gants à ta couleur, et dans les mains des soldats). Ils sont générés par des scripts Python Blender (`tools/blender/`), exportés en glTF et compressés avec meshopt (~240 Ko au total). La visée verticale et le recul sont ajoutés par-dessus les animations.
- **Graphismes** : post-traitement (*postprocessing*) avec bloom, tonalité ACES, étalonnage, vignette, anticrénelage SMAA, occlusion ambiante N8AO, reflets d'environnement tirés du ciel. **4 niveaux de qualité** (Bas, Moyen, Élevé, Ultra), choisis automatiquement (Moyen sur mobile, Élevé sur PC) et modifiables.
- **Nouveau menu** : grand titre, onglets (Jouer, Profil, Classement, Amis, Réglages, Aide) et **ton soldat en 3D dans le décor**, avec ton skin et ton nom (il change d'arme de temps en temps). Onglet **Réglages** : qualité graphique, champ de vision (60–100°), sensibilité, volumes, affichage des FPS.
- **S'accroupir et glisser** : `C` (ou ⤓ sur mobile) pour s'accroupir. La silhouette, et donc la hitbox, est plus basse, et on se déplace plus lentement. En plein sprint, `C` déclenche une **glissade** (élan qui retombe, son de frottement) ; sauter pendant la glissade garde l'élan. Les messages rapides passent sur `T`.
- Régénérer les modèles : `npm run assets` (nécessite Blender 4 et numpy).

## Droits et licences

Le jeu est la propriété de lenouarrr18-cell (voir [LICENSE](LICENSE)). Il utilise three.js, ws et pg (MIT), postprocessing (zlib) et n8ao (ISC) ; le corps des soldats vient des données MakeHuman (CC0) ([THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).

## Architecture
```
client/   le jeu dans le navigateur (Three.js) : rendu, commandes, interface
client/assets/  modèles glTF (soldat animé, armes, véhicules) générés par Blender
tools/blender/  scripts Python Blender qui fabriquent ces modèles
server/   serveur Node.js + WebSocket : salles, règles, bots
shared/   code commun client/serveur : carte, physique, armes, constantes
docs/     concept du jeu et guide de mise en ligne
```

📄 Vision complète du jeu : [docs/CONCEPT.md](docs/CONCEPT.md)
