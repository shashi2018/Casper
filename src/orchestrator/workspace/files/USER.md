# User Context

User context — timezone, primary accounts, communication preferences, and active goals — is stored in Firestore at:

```
users/{userId}/workspace/user
```

The Firestore document is loaded at turn start and replaces this file wholesale. This FS version is used only for new users who have no Firestore document yet.

**New-user defaults:**
- Timezone: US/Eastern
- Preferred channel: Telegram
- Financial brief: enabled, 06:00 ET
- News brief: enabled, 07:30 ET
- Autonomy default: supervised + brief

Update user context via Firestore directly or via a future `/workspace edit user` command.
