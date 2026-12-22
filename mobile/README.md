# JBCS Mobile

JBCS Mobile is an Expo app for Android and iPhone. It uses the existing JBCS finance API and database; it does not create a separate accounting system.

## Free first run

1. Install Node.js 22.13 or later.
2. Open a terminal in this folder and run npm install.
3. Copy .env.example to .env. The default server is the dedicated mobile API hostname: https://api.jodhen.com. The hostname serves only the mobile API routes; the existing Finance website keeps its current deployment protection. The API enforces JBCS sign-in, workspace membership and permissions.
4. Run npx expo start.
5. Install Expo Go for free and scan the QR code on your phone.

## Current scope

- Existing JBCS email/password sign-in and workspace membership checks.
- Secure device storage for mobile session tokens and automatic token refresh.
- Overview, invoices, expenses, sales receipts, supplier payments, money owed, journal entries and accounting reports.
- Create draft invoices, expenses and sales receipts using existing JBCS APIs.
- Uses the Johden/JBCS red, white and charcoal logo styling.

## Backend

The matching feature/jbcs-mobile-app backend branch must be deployed before mobile token sign-in works. It adds mobile token responses and refresh support while retaining the existing browser login path. The service-role key remains on the server and is never included in the mobile app.

Expo Go supports free local testing. Official app-store publishing may have separate developer-account fees; they are not required to develop or test this app.
