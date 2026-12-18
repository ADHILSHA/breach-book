---
id: BB-005
title: Firebase rules gave every newly registered account full read and write access
check: firebase-open-rules
stack: [firebase]
disclosed: 2024-01-11
fixed: 2024-01-10
disclosure: https://www.404media.co/hackers-break-into-hiring-ai-chat-bot-chattr/
fix_evidence: https://mrbruh.com/chattr/
impact: Names, phone numbers, email addresses, some plaintext passwords, messages and shift schedules of applicants and staff at fast-food employers
---
## What went wrong

A hiring chatbot used by fast-food employers kept applicant and staff data in Firebase. Its rules allowed any signed-in account to read and write the whole database, and anyone could create an account. Being signed in was treated as being trusted, so a stranger who registered had the same access as the company's own admins. The researcher reported it, and the company patched the rules the next day.

## How to spot it

Read your `firestore.rules` and `database.rules.json`. A rule that only checks `request.auth != null`, above all on a wildcard path such as `{document=**}`, lets every account touch every record. Breach Book's Firebase check reports these rules.

## The fix

Tie each path to the signed-in user who owns it, and keep admin work on the server with the Admin SDK.

```
match /applicants/{applicantId} {
  allow read, write: if request.auth != null
    && request.auth.uid == resource.data.ownerId;
}
```

Firebase's guide: https://firebase.google.com/docs/rules/basics
