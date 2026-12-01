// Firebase settings for shared editing.
// Paste the web app config from Firebase console → Project settings → Your apps.
// These values are not secret: access is controlled by firestore.rules.
// While this is null, the reports work as before and edits stay in each browser only.
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyDFIeyjpgCkpm3oMsRM_BMTpyLE3Ai8F0w",
  authDomain: "almazan-tmpdb.firebaseapp.com",
  projectId: "almazan-tmpdb",
  storageBucket: "almazan-tmpdb.firebasestorage.app",
  messagingSenderId: "286267472657",
  appId: "1:286267472657:web:b5f86597791b391f8beab0"
};

// The single shared editor account created in Firebase → Authentication → Users.
// Its password is the edit passcode; it is never stored in this site.
window.EDITOR_EMAIL = "editor@almazangc.github.io";
