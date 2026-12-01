# Shared editing setup (Firebase)

The RPTAMS and TD-SCAN pages save edits to Firebase, so every visitor sees the
same data. Anyone can view; saving asks for the edit passcode once per browser.

Until step 5 is done the site works as before (edits stay in each browser).

1. **Create the project.** Go to <https://console.firebase.google.com>, choose
   *Add project*, and give it any name. Google Analytics is not needed.
2. **Turn on the database.** *Build → Firestore Database → Create database*.
   Pick a location near you (e.g. `asia-southeast1`) and start in
   **production mode**.
3. **Set the rules.** In *Firestore Database → Rules*, replace everything with
   the contents of [`firestore.rules`](firestore.rules) and click **Publish**.
4. **Create the editor account.** *Build → Authentication → Get started →
   Email/Password → Enable → Save*. Then *Users → Add user*:
   - Email: `editor@almazangc.github.io`
   - Password: the edit passcode
5. **Connect the site.** *Project settings (gear) → Your apps → Web (`</>`)*,
   register an app (no hosting needed), and copy the `firebaseConfig` object
   into [`shared/firebase-config.js`](shared/firebase-config.js) in place of
   `null`. Commit and push.
6. **Allow your domain.** *Authentication → Settings → Authorized domains →
   Add domain*: `almazangc.github.io`.

## Changing the passcode

*Authentication → Users*, open the menu on the editor account and choose
*Reset password* or delete and re-add the user with the new password. Browsers
that are already unlocked stay unlocked until someone clicks **Lock**.

## Undoing a bad edit

Every save is also kept under *Firestore → reports → (rptams or td-scan) →
history*. To restore one, copy its `json` value into the `json` field of the
`reports/rptams` (or `reports/td-scan`) document.
