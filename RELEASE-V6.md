# GVANTSA PSYCHOLOGY V6.0 — release candidate

Public informational pages and the administrator panel are deployable. Intake remains disabled until the outstanding production checks pass. Do not treat this checklist as a security certification.

## Before enabling public intake
- Confirm the data controller, contact address, privacy notice, retention and deletion procedure with the actual operator.
- Verify current deployed Firestore rules in Firebase Console against the reviewed candidate. Root firestore.rules is the deny-all starter; do not deploy it.
- Verify old site's compatibility or retire the old client; do not permit competing direct schedule writes.
- Confirm App Check attestation for all legitimate clients, then plan and verify enforcement.
- Add server-enforced abuse controls beyond anonymous UID rate limits.
- Complete an isolated full booking and contact flow test, including competing requests and cancellation.
- Verify mobile administrator and public interfaces using genuine records. Do not create fictional production appointments or payments.
- Restrict GitHub repository visibility appropriately; review deployment permissions before changing visibility.

## Tests
Existing static and emulator workflows plus isolated browser smoke checks. Browser smoke fixtures are deliberately synthetic and intercepted locally; never deployed as database records. These tests cover public read-only state, not live submission or administrator authorization.
