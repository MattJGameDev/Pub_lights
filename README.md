# Pub Lights
A small web app for a group of friends. Tap your light when you get to the pub and it turns green for everyone who has the app open. Lights go out by themselves after 3 hours.

- **Change the wording or the time limit:** `config.js`
- **Database:** Firebase Firestore, project `pub-lights`. `firestore.rules` must be pasted into Firestore > Rules in the Firebase console whenever it changes.
- **Put it online:** GitHub Pages, set to deploy from a branch, folder `/ (root)`. There is no build step.
- **Update the Firebase code:** `npm install`, then `npm run vendor`.
- **Test:** `npm test` (needs Java and Playwright). It uses a local copy of Firebase, not the real one.
