---
id: BB-007
title: An AI chat app's Firebase backend was readable by anyone
check: firebase-open-rules
stack: [firebase]
disclosed: 2026-01-29
fixed: 2026-01-20
disclosure: https://www.404media.co/massive-ai-chat-app-leaked-millions-of-users-private-conversations/
fix_evidence: https://www.malwarebytes.com/blog/news/2026/02/ai-chat-app-leak-exposes-300-million-messages-tied-to-25-million-users
impact: About 300 million chat messages tied to about 25 million users, as the reporting describes it
---
## What went wrong

A popular AI chat app stored users' conversations in Firebase. Its security rules did not limit reads to the user who owned each conversation, so the stored chats of millions of users could be read by people outside the app. A researcher reported it, and the reporting says the developer fixed it across its apps within hours. The fix was reported by the press; we found no statement from the developer itself.

## How to spot it

Open `firestore.rules` and `database.rules.json` and look for `allow read: if true`, a rule with no condition, or a test-mode date check such as `request.time < timestamp.date(...)` that was never replaced. Breach Book's Firebase check reports each of these.

## The fix

Give each user's data its own path and let only that user read it.

```
match /users/{userId}/chats/{chatId} {
  allow read, write: if request.auth != null && request.auth.uid == userId;
}
```

Firebase's guide: https://firebase.google.com/docs/rules/basics
