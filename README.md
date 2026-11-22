# Orbit

Un overlay de bureau Windows qui réagit à ta musique Spotify : pochette en orbite, rayons qui
suivent le son du PC, paroles synchronisées, file d'attente interactive, fond d'écran animé…
Tout se compose librement dans un éditeur de disposition.

Deux versions dans ce dépôt :

| Dossier | Version | Pour qui |
|---|---|---|
| [`orbit/`](orbit/) | **Orbit** | la version complète, rendu le plus net |
| [`orbit-lite/`](orbit-lite/) | **Orbit Lite** | la même chose en plus léger en mémoire (voir [LITE.md](orbit-lite/LITE.md)) |

N'en lance qu'une seule à la fois.

## Installer (Windows 10/11)

1. Télécharge `Orbit-Setup-x.y.z.exe` ou `Orbit-Lite-Setup-x.y.z.exe` dans les **Releases**.
2. Lance l'installateur. Il n'est pas signé, donc Windows SmartScreen peut afficher
   « Windows a protégé votre ordinateur » : clique sur **Informations complémentaires › Exécuter quand même**.
3. Lance **Orbit** depuis le menu Démarrer. L'icône apparaît près de l'horloge (zone de notification).

Python et Node ne sont **pas** nécessaires pour utiliser l'application installée.

## Connecter Spotify (une seule fois)

Chaque utilisateur utilise **sa propre** application Spotify (gratuite) : aucune clé n'est fournie avec Orbit.

1. Va sur <https://developer.spotify.com/dashboard>, connecte-toi et clique sur **Create app**
   (nom libre, coche **Web API**).
2. Dans **Redirect URIs**, ajoute exactement : `http://127.0.0.1:8765/callback`
3. Icône Orbit › **Spotify settings…** : colle le **Client ID**, clique sur **Save**, puis **Connect Spotify**.

La connexion est enregistrée localement dans ton profil Windows
(`%APPDATA%\orbit-widget\spotify` ou `%APPDATA%\orbit-lite\spotify`). Elle n'est jamais envoyée ailleurs que chez Spotify.
Mettre en pause, passer à la suivante, etc. nécessite un compte Spotify **Premium** (limitation de Spotify).

## Utilisation

- **Icône Orbit › Edit layout…** : ajoute des éléments, déplace-les, redimensionne-les et règle-les.
  Tu peux garder plusieurs dispositions et passer de l'une à l'autre.
- **On the desktop / Always on top / Hidden** : l'overlay derrière tes fenêtres, au-dessus, ou caché.
- Les clics passent à travers l'overlay, sauf sur ses boutons (file d'attente, contrôles).
- Le son est lu directement depuis ta carte son (aucune permission à donner).

Éléments disponibles : Cover + rays, Queue (boule de pochette + file défilante, cliquable),
Lyrics, Karaoke lyrics, Word path, Light line, Particles, Animated background (dont la recoloration
d'une couleur de ton fond d'écran selon la pochette). Cover + rays et Queue proposent 10 styles d'anneaux.

### Créer ses propres éléments

Chaque élément est un fichier `.js` dans le dossier `elements` de l'application (icône ›
Edit layout › **Elements folder**). Copie `_template.js`, puis clique sur **Reload elements**.
Le guide complet est dans [`elements/README.md`](orbit/desktop/elements/README.md).

## Lancer depuis le code source

```powershell
cd orbit\desktop      # ou orbit-lite\desktop
npm install
npm start
```

Depuis le code, le helper Spotify (`server.py`) tourne avec Python 3.10+ (bibliothèque standard uniquement).

## Construire les installateurs

```powershell
.\build-release.ps1
```

Le script empaquette le helper Spotify en `orbit-helper.exe` (PyInstaller, dans un environnement
virtuel), puis produit les deux installateurs NSIS avec electron-builder dans `*\desktop\dist\`.

## Vie privée

- Aucune clé d'API, aucun identifiant ni jeton n'est inclus dans ce dépôt ou dans les installateurs.
- Le helper n'écoute que sur `127.0.0.1` : il n'est joignable que depuis ton propre PC.
- Les paroles viennent de [lrclib.net](https://lrclib.net) : seuls le titre, l'artiste, l'album et la durée de la chanson y sont envoyés.
