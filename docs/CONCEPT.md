# Warzon Lord : Duty calls you — Dossier de concept (nom de travail initial : LORDFALL)

> Nom de code provisoire. Shooter multijoueur cross-play **PC / Android / iOS**,
> dans la famille des Call of Duty et Fortnite, avec une mécanique centrale qui lui est propre.

---

## 0. Point important avant tout : le nom

« Warzone » est une marque utilisée par Activision (*Call of Duty: Warzone*), et
« Duty calls you » fait directement écho à *Call of Duty*. Sur les stores (Google Play,
App Store, Steam), un nom aussi proche expose à un retrait ou à une réclamation.
**On garde le dépôt tel quel, mais le jeu doit sortir sous un nom original.**

Pistes : **LORDFALL**, **CROWNBREAK**, **IRON THRONE ZERO**, **WARLORDS: FRACTURE**, **SIEGEFALL**.
(À vérifier sur les registres de marques avant tout choix définitif.)

---

## 1. Le pitch en une phrase

> **Un battle royale tactique où on ne cherche pas seulement à survivre : on prend
> le pouvoir. Capture une forteresse, deviens Seigneur, et tiens ton trône pendant que
> tout le serveur vient te le prendre.**

Ce qu'on garde de CoD : le gunplay sec et nerveux, le TTK court, les killstreaks.
Ce qu'on garde de Fortnite : la lisibilité, le style, la progression saisonnière, le cross-play.
**Ce qu'on apporte de neuf : le système de Seigneurie.**

---

## 2. Le cœur du jeu : la Seigneurie (le « banger »)

La carte est découpée en **6 à 8 territoires**, chacun avec une **forteresse**.

### Devenir Seigneur
- Une escouade capture une forteresse (zone de capture + tenir 45 s).
- Son chef devient **Seigneur du territoire** : il est visible sur la carte de tout le monde.
- Le territoire lui rapporte un **tribut** toutes les 30 s (monnaie de match).

### Le pouvoir du Seigneur
Le tribut permet d'acheter, depuis la forteresse :
| Pouvoir | Effet |
|---|---|
| **Fortifier** | Murs et tourelles déployables autour de la forteresse (pas de construction libre à la Fortnite : jouable au tactile) |
| **Frappe** | Drone, frappe de mortier, radar — les killstreaks, mais *achetés* |
| **Décret** | Effet sur tout le territoire : brouillard, couvre-feu (les ennemis apparaissent au radar), interdiction des véhicules |
| **Mercenaires** | Payer des PNJ (ou même **soudoyer une autre escouade** : alliance temporaire avec trahison possible) |

### Le prix du trône
- Plus un Seigneur possède de territoires, plus il est **visible** et plus la **Fracture**
  (la zone mortelle) se rapproche de **lui**.
- La zone n'est donc pas un cercle aléatoire : **elle se resserre vers les territoires les plus puissants**.
  Résultat : la fin de partie est toujours un siège épique autour du Seigneur dominant.
- Tuer un Seigneur = **Régicide** : on récupère la moitié de son trésor et un pouvoir unique.

### Pourquoi c'est fort
- **Chaque partie raconte une histoire** (« on a tenu le château 8 minutes contre 4 escouades »).
- C'est **taillé pour le streaming et les clips** : il y a toujours une cible, un roi, un siège.
- Ça donne une raison stratégique de bouger, sans dépendre seulement d'une zone aléatoire.
- Les joueurs moins bons au tir peuvent briller par la stratégie (économie, alliances, défense).

---

## 3. Modes de jeu

| Mode | Joueurs | Durée | Rôle |
|---|---|---|---|
| **Couronne** (mode phare) | 48 (12 escouades de 4) | 20 min | Battle royale + Seigneurie |
| **Siège** | 6 contre 6 | 10 min | Attaque/défense d'une forteresse, réapparition — le « CoD rapide » |
| **Duel de Seigneurs** | 2 contre 2 | 5 min | Classé, compétitif |
| **Bac à sable** | 1–16 | libre | Entraînement, bots, mode créatif plus tard |

> Volontairement **48 et non 100–150 joueurs** : c'est ce qui permet de tourner correctement
> sur un téléphone de milieu de gamme et de garder des coûts serveur raisonnables.
> On pourra monter plus tard.

---

## 4. Gameplay

- **Vue** : FPS sur PC, FPS par défaut sur mobile avec option TPS (aide à la lisibilité tactile).
- **Mouvement** : sprint, glissade, escalade de rebord, parachute/wingsuit au largage. Pas de
  « bunny hop » ni de mouvement trop technique (équité tactile vs souris).
- **Armes** : 6 familles (fusil d'assaut, SMG, sniper, fusil à pompe, LMG, pistolet), plateformes
  modulables (viseur, canon, chargeur) — système d'armurerie à la CoD, mais simplifié.
- **Rareté au sol** + **chargement personnalisé achetable** en forteresse : le meilleur des deux mondes.
- **Véhicules** : quad, blindé léger, hélicoptère de transport (pas d'hélico d'attaque au début).
- **Destruction partielle** : murs de forteresse, portes, tourelles destructibles (scriptée, pas physique complète).

### Équité cross-play
- **Matchmaking par périphérique d'entrée** (tactile / manette / clavier-souris), avec possibilité
  de fusionner les files si la population est faible.
- **Aide à la visée** uniquement en tactile et manette, réglée côté serveur.
- **Pas de pay-to-win** : tout ce qui est payant est cosmétique.

---

## 5. Direction artistique

Ni le réalisme de CoD (trop cher, trop lourd sur mobile), ni le cartoon de Fortnite (trop copié).

> **« Militaire stylisé »** : formes lisibles et un peu exagérées, palette forte par territoire,
> éclairage dramatique. Univers de **guerre féodale moderne** : seigneurs de guerre, bannières,
> blasons d'escouade sur les murs capturés, châteaux reconvertis en bases militaires.

- Le **blason d'escouade** est personnalisable et s'affiche sur les forteresses capturées
  → très fort pour l'identité et le cosmétique.
- Budget mobile : 60 FPS en Moyen sur un téléphone de 2023 milieu de gamme, 30 FPS minimum en Bas.

---

## 6. Architecture technique

### Décision pour le démarrage : **jeu web (Three.js + Node.js)**

Objectif n°1 : jouer **tout de suite** entre potes, gratuitement, sur PC, Android et iPhone.
Le navigateur est la seule plateforme qui coche tout sans store, sans frais de compte développeur
et sans validation : un lien suffit. Le prototype v0.1 est construit comme ça (voir README).
Quand on visera les stores, le même jeu pourra être emballé en appli (Capacitor) ;
si on a besoin de bien plus de puissance graphique, on portera vers Unity, comme décrit ci-dessous.

### Moteur pour la version « grand public » : **Unity 6 (URP)**
| | Unity 6 | Unreal Engine 5 | Godot 4 |
|---|---|---|---|
| Mobile | ✅ excellent | ⚠️ possible mais lourd | ⚠️ correct |
| Multijoueur shooter | ✅ via Photon Fusion 2 / FishNet | ✅ natif et solide | ❌ peu d'outillage |
| Courbe d'apprentissage | ✅ C#, énorme communauté | ⚠️ C++/Blueprints, plus exigeant | ✅ simple |
| Petite équipe | ✅ | ⚠️ | ✅ |

Unreal est le choix si l'équipe vise un rendu très réaliste et maîtrise déjà le moteur.
Pour une petite équipe qui vise **d'abord le mobile + PC**, Unity est le plus réaliste.

### Réseau (le point le plus critique)
- **Serveur autoritaire dédié** : le client n'est jamais cru (anti-triche de base).
- **Prédiction côté client + réconciliation** : le mouvement paraît instantané.
- **Compensation de lag (rewind)** : le serveur « remonte le temps » pour valider un tir.
- **Tick rate** : 30 Hz en Couronne, 60 Hz en Siège / Duel.
- **Intérêt réseau (AOI)** : chaque joueur ne reçoit que ce qui est proche de lui → indispensable à 48 joueurs sur mobile.
- Stack : **Photon Fusion 2** (mode serveur dédié, lag compensation intégrée) *ou* **FishNet** (open source, gratuit).

### Services en ligne
| Besoin | Solution |
|---|---|
| Comptes, amis, groupes, cross-play, chat vocal | **Epic Online Services** (gratuit) |
| Anti-triche | **Easy Anti-Cheat** (inclus dans EOS) + validation serveur |
| Matchmaking, classements, inventaire, saisons | **Nakama** (open source, auto-hébergé) |
| Hébergement des serveurs de jeu | **Edgegap** ou **AWS GameLift** (serveurs Linux headless, mondiaux) |
| Achats intégrés | Google Play Billing, StoreKit (iOS), Steam — validation des reçus côté serveur |
| Analytique / crashs | Unity Analytics ou GameAnalytics, Sentry |

### Schéma
```
 [Client PC]  [Client Android]  [Client iOS]
       \             |             /
        \—— EOS (auth, groupe, vocal, anti-triche) ——/
                     |
              [Nakama : matchmaking, profils, boutique, saisons]
                     |  attribue un serveur
       [Serveur de jeu dédié Unity headless — Linux, autoritaire]
              hébergé sur Edgegap / GameLift (EU, NA, Asie)
```

### Structure du code (prévue)
```
/client        Projet Unity (jeu, UI, rendu, entrées tactiles/souris/manette)
/shared        Code commun client/serveur : règles d'armes, Seigneurie, données
/server        Build headless + logique autoritaire
/backend       Modules Nakama (TypeScript/Go) : matchmaking, économie, saisons
/tools         Outils de build, CI (GitHub Actions), pipelines d'assets
/docs          Ce document, design détaillé, specs
```

---

## 7. Modèle économique

- **Free-to-play** sur les 3 plateformes.
- **Passe de combat saisonnier** (saisons de 8–10 semaines, chacune = une nouvelle « guerre de succession » avec carte remaniée et lore).
- **Cosmétiques** : skins d'opérateur, camos d'arme, **blasons et bannières** (unique au jeu), animations de prise de trône.
- **Jamais** : armes payantes, boosts de stats, loot boxes à contenu aléatoire payant (interdites ou encadrées dans plusieurs pays).

---

## 8. Feuille de route réaliste

Un jeu à la Fortnite représente des centaines de personnes sur des années. La clé est de
**construire petit, valider le fun, puis grossir.**

| Phase | Durée indicative | Livrable |
|---|---|---|
| **0. Prototype gameplay** | 1–2 mois | Déplacement + tir + 1 arme, en local, sur PC et Android. On valide la *sensation*. |
| **1. Prototype réseau** | 2 mois | Mode **Siège 6v6** en ligne, serveur dédié, prédiction + lag comp. Contrôles tactiles. |
| **2. Vertical slice** | 3–4 mois | 1 territoire complet, Seigneurie fonctionnelle, 6 armes, DA définie. **Test de fun avec 20–50 joueurs.** |
| **3. Alpha fermée** | 3 mois | Mode Couronne 48 joueurs, carte complète, comptes, matchmaking, anti-triche. |
| **4. Bêta / soft launch** | 2–3 mois | Lancement dans 1–2 pays (ex. Canada, Philippines) sur Android pour tester rétention et serveurs. |
| **5. Lancement mondial** | — | iOS + Android + PC (Steam), saison 1. |

**Indicateurs à surveiller dès la bêta** : rétention J1 > 40 %, J7 > 15 %, latence médiane < 60 ms, crash < 1 %.

---

## 9. Ce qu'il me faut pour démarrer

1. **L'équipe** : solo, quelques personnes, studio ? Qui code, qui fait la 3D ?
2. **Expérience** : déjà utilisé Unity, Unreal, ou rien ?
3. **Budget** : assets payants (Asset Store, Fab) et serveurs possibles, ou 100 % gratuit au début ?
4. **Priorité de plateforme** : mobile d'abord (plus grand marché) ou PC d'abord (plus simple à développer) ?

Avec ces réponses, la prochaine étape concrète est la **Phase 0** : je peux générer la structure
du projet Unity, le contrôleur FPS (souris + joystick tactile), le système d'armes modulaire et le
squelette réseau.
