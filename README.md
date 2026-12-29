# Sabor Latino POS

- `index.html` — staff POS (register, orders, kitchen, phone, sales, menu). Needs the staff sign-in.
- `order.html` — public online-ordering store.
- `firebase-config.js` — Firebase web config (safe to be public).
- `square-config.js` — Square application ID + location ID (safe to be public). **Never put the Square access token in this repo.**
- `firestore.rules` — paste into Firebase → Firestore → Rules.

Card payments at the counter hand the total (tip included) to the Square app on the iPad
through Square's Point of Sale API and come back to this page when approved.
