# Chain Chaos II — Firebase setup

The game keeps its existing local save (`cce_save_v2`) and adds Firebase Authentication + Cloud Firestore.

## 1. Create a Firebase project
1. Open https://console.firebase.google.com/ and create a project.
2. Add a **Web app**.
3. Copy the Web app config values into `firebase-config.js`.
4. In **Authentication → Sign-in method**, enable **Email/Password**.
5. Create a **Cloud Firestore** database.

## 2. Apply Firestore rules
Publish the contents of `firestore.rules` in Firestore → Rules.

These rules allow each signed-in user to access only their own `players/{uid}` document.

## 3. Deploy
Commit all files to the same GitHub Pages site:
- `index.html`
- `firebase.js`
- `firebase-config.js`
- `firestore.rules`

## Save migration behavior
- Existing local save remains in browser storage.
- First sign-in creates a cloud copy if no cloud save exists.
- If a cloud save already exists, the app asks whether to use the local or cloud copy.
- Normal game saves are synchronized after a source has been selected.
- Never share a Firebase service-account key or private credential in client-side files.

## Current scope
Firebase Authentication and private cloud-save synchronization are wired. NPC rankings and simulated chat remain local game simulations; they are not represented as real online multiplayer.
