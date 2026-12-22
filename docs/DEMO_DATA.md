# Medora demo specialists

This seed script writes directly to MongoDB. It does not call the public API.

## What it adds

- Ten clearly marked demo doctor profiles with synthetic portrait images.
- Missing matching department records, where needed.
- Six future 30-minute booking slots per demo doctor across the next five days.
- Active doctor user records using the `@medora.test` email domain.

Doctor profiles are approved so they can appear in the public directory. Their license numbers start with `DEMO-LIC`.

## Run from the backend folder

Make sure your backend `.env` has the correct `MONGODB_URI` and `DB_NAME` values, and that the MongoDB user has read/write permission.

PowerShell:

```powershell
npm install
$env:DEMO_DOCTOR_PASSWORD = "DemoDoctor@123"
npm run demo:seed
```

Set `DEMO_DOCTOR_PASSWORD` only when you need to sign in to the demo doctor accounts. For a public deployment, use a unique temporary password and change it before sharing the accounts. When the variable is omitted, the script generates a random password that it does not print.

The script is safe to rerun: it updates the same `@medora.test` doctor profiles and only inserts availability slots that do not already exist.

At least one active clinic must already exist. Existing departments and clinics are reused; missing specialty departments are created. No real patient accounts or existing doctor accounts are modified.
