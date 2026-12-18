# firebase-open-rules

**Severity:** high

Firebase apps talk to Firestore and the Realtime Database straight from the browser. Security rules are the only thing deciding who can read and write. Rules left in test mode, or written as `if true`, open the whole database to anyone.

## What the repo scan reads

- Firestore rules files (`*.rules` with `service cloud.firestore`): any `allow` with no condition, `if true`, the test-mode `request.time < timestamp.date(...)`, or `request.auth != null` on a recursive wildcard such as `{document=**}`
- Realtime Database rules (`database.rules.json`): `".read": true`, `".write": true` or `"auth != null"`

Storage rules are covered by `public-bucket`.

## What it can't see

Rules edited only in the Firebase console and never saved to the repo. There is no URL mode for this check.

## The fix

Match each collection by name and allow access only to the document's owner:

```
match /chats/{chatId} {
  allow read, write: if request.auth != null && request.auth.uid == resource.data.ownerId;
}
```

Test the rules in the emulator before you deploy. Firebase's guide: https://firebase.google.com/docs/firestore/security/get-started
