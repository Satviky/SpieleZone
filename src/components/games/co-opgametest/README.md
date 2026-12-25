# WAYFARER — two-player P2P road game prototype

A modular, static browser prototype using **Trystero + WebRTC + Three.js**. The frontend can be deployed directly to GitHub Pages; there is no build step, Node game server, or database in this version. Trystero and Three.js are loaded from public ES module CDNs.

## Features in this prototype

- Create private or public rooms (two players maximum).
- Six-character room codes and shareable invite links.
- Random default display names; editable in Settings / lobby profile.
- Lobby with live player presence, host indicator, and player count.
- Text chat over Trystero actions / WebRTC data channels.
- Optional microphone voice chat over WebRTC media streams.
- Host selects which traveller is blind and starts the journey.
- Host-authoritative movement: guest inputs are sent to the host, and the host publishes the resulting game state.
- Level selector with ten slots; Level 1 is playable. Completing Level 1 unlocks Level 2 locally for both players; Level 2 is shown as unlocked but is not playable yet.
- Level 1 is a simple Three.js road through a low-poly forest.
- Settings for display name, voice volume, and the game's Discord invite link.

## Run locally

Requires Python 3 (or any simple static HTTP server). From this folder run:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`. The game uses remote ES module CDNs, so the browser needs internet access. To test two different players, use two different browsers or one normal window and one private/incognito window. Trystero browser identities are shared by tabs in the same browser profile, so two tabs in one profile may appear as one user.

There is no production build step: the site is plain static HTML, CSS, and JavaScript modules.

## GitHub Pages deployment

1. Push this folder to a GitHub repository.
2. In the repository, open **Settings → Pages** and set the source to **GitHub Actions**.
3. Push to the `main` branch. The included `.github/workflows/deploy.yml` publishes the static `index.html` and `src/` files.
4. Add your Discord invite in the in-game Settings screen after opening the deployed site.

## Networking notes

- Trystero's default strategy uses public Nostr relays for discovery/signalling. The relay exchanges encrypted WebRTC setup information; after a direct connection is established, room state, chat, and voice flow peer-to-peer.
- No dedicated Node.js game server or database is used.
- Public rooms use an experimental shared Trystero directory room. It sends short-lived room announcements and is intended only for small-scale testing. Everyone browsing the directory joins the same P2P discovery room, so it is **not suitable for a large public launch**. For production, replace it with a small directory endpoint or managed realtime listing.
- WebRTC direct connectivity is not guaranteed on every network. Some restrictive NATs/firewalls require a TURN relay. This prototype uses Trystero's default ICE configuration; TURN may add a cost if you later need reliable global connectivity.
- Microphone access requires HTTPS or `localhost` and user permission. Voice is optional.
- The host-authoritative model is cooperative, not anti-cheat hardened. The host is the only client that applies movement input, but this prototype does not yet use Trystero's cryptographic `roles()` plugin to enforce host-only state writes. Add that before treating room state as trusted.
- Public rooms and private rooms are not an authentication system. Do not use sensitive personal information in room names or chat.

## Modules

```text
src/
  config.js              Shared constants and random names/codes
  main.js                App entry point
  styles.css             UI styling
  ui/app.js              Screens, lobby, settings, chat, game flow
  network/room.js        Trystero room, presence, state, actions
  network/directory.js   Experimental public-room directory
  network/voice.js       WebRTC microphone stream and volume
  game/level1.js         Three.js Level 1 road scene
```

## Current limitations / next work

- Level 1 is an environment and simple forward/back movement prototype, not the final game mechanics.
- The blind player gets a dark screen and relies on the guide's voice; there are no obstacle puzzles yet.
- Level completion is host-triggered once the blind traveller reaches the finish threshold.
- Progression is stored in each player's browser local storage, not a cross-device account.
- Public directory announcements are temporary and best-effort.
- Add a cryptographically enforced host role, reconnect handling, better network diagnostics, and a TURN fallback before release.
