---
id: BB-006
title: Firestore rules let a user change the owner field on a shared document
check: firebase-open-rules
stack: [firebase]
disclosed: 2024-09-23
fixed: 2024-08-26
disclosure: https://www.techzine.eu/news/applications/124668/leak-in-arc-browser-fixed-after-one-day
fix_evidence: https://9to5mac.com/2024/09/21/arc-browser-security-vulnerability/
impact: Custom code that a user wrote could be set to run in another user's browser; the company says no users were affected (CVE-2024-45489)
---
## What went wrong

A web browser let users save small site customizations in Firestore, each tagged with the account that created it. The rules checked who could write a document but did not stop a writer from changing that creator field. Since the browser loaded customizations by creator, a document could be pointed at someone else's account. The company fixed the rules a day after the report and said no users were affected.

## How to spot it

In `firestore.rules`, look at each `allow update` on a document that has an owner or creator field. If the rule does not compare the new value of that field with the old one, any writer can hand the document to another account.

## The fix

Keep ownership fields fixed after creation.

```
allow update: if request.auth.uid == resource.data.creatorId
  && request.resource.data.creatorId == resource.data.creatorId;
```

Firebase's guide: https://firebase.google.com/docs/firestore/security/rules-conditions
