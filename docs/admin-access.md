# V2 administrator access — configuration draft
The admin login checks the server document `v2_admin_roles/{uid}`, with fields `role: "admin"` and `active: true`. Create the document only through the trusted Firebase Console for the verified administrator. Never allow client writes to this role collection.

Before creating the role document or enabling any data access, inspect the current live Firestore rules. Firebase overlapping matches combine permissions with OR; a broad existing allow can defeat a narrower deny. Preserve legitimate legacy routes and test the merged policy with anonymous, non-admin, and admin accounts.

Candidate block, to be integrated within the existing database match only after review:
```text
match /v2_admin_roles/{uid} {
  allow get: if request.auth != null && request.auth.uid == uid;
  allow list, create, update, delete: if false;
}
```

This is not a complete deployable ruleset. The repository's fail-closed rules are intentionally not deployed to the shared live project. The role UI is not itself a security boundary. No consultation or financial data collection is enabled.
