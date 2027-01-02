# Sabor Latino POS — project brief (for any agent working in this repo)

Restaurant: Sabor Latino Café & Pupusería, Cedar City, UT. Owner contact: Stev.
Live site (GitHub Pages, branch `main`, root): https://stevenabregolol-sketch.github.io/SaborLat2/
Go-live: **Friday Jan 1, 2027**. Square stays the card processor.

## Who owns what
- **Product agent (POS + website look/features):** `index.html` UI, `menu.js`, `es.js`, `img/`, `fonts/`.
- **Technical agent (payments, database, server):** `firebase-config.js`, `square-config.js`, `firestore.rules`,
  `worker/`, and these code areas inside `index.html` — do not change them without coordinating:
  `fbConnect`, `connect`, `subscribeDay`, `addOrder`, `patchOrder`, `saveCfg`, `claimNum`, `archiveOld`, `readArchive`,
  `SQ` (Square app hand-off) + `sqLeftover`, `PAYW` + `placeOnline` (online card payments), `completeSale`'s `sqTxn` lines,
  the `#login` staff sign-in screen.

## Files
- `index.html` — the whole app (vanilla JS, one file). Hash routes: #register #orders #kitchen #phone #sales #menu #order.
  Staff screens need the Firebase email/password sign-in (once per device).
- `order.html` — the public store. **Generated** from index.html: after editing index.html run
  `python3 tools/make_store_page.py index.html order.html` and commit both.
  **Run it after changing `menu.js` or `es.js` too:** it updates their `?v=` tag in both pages, otherwise browsers keep the old menu.
- `menu.js` — menu + prices in cents + `priceLine()`. Also bundled into the payment server:
  after changing it, run `bash worker/build.sh` and tell Stev to re-paste `worker/worker.js` into Cloudflare.
- `es.js` — Spanish for the store. Staff Spanish is the `PES` dictionary inside index.html (`p()` helper); store text uses `t()`.
- `firebase-config.js`, `square-config.js` — public IDs only. **Never commit the Square access token or the Firebase service key.**
- `firestore.rules` — database rules (Stev pastes into Firebase → Firestore → Rules).
- `worker/` — Cloudflare Worker for online payments (re-prices cart from menu.js, charges via Square, saves order to Firestore).

## Data (Firestore, project sabor-latino-pos, us-west3)
- `orders/{id}`: `{id,num,day:'YYYY-MM-DD',at,source:'pos'|'online'|'phone',type,name,phone,pickup,lines[],sub,tax,tip,total,pay,status,at_<status>,sqTxn?,sqPayment?}`
  status: new → cooking → ready → done (or void). Money is integer cents.
- `config/main` {taxRate 7.75, prepMin, soldOut{}, status, online}. `nums/{day}` {last} order counter. `archive/{day}-{n}` orders older than 30 days.

- Ingredients taken off by online customers live in the line's `picks._no`, e.g. `{Tomato: 1}` (POS lines use `ing`). `priceLine()` ignores it and the
  worker saves `picks` untouched, so keep passing `picks` through. `ingText()` turns both into the kitchen's NO tags.
- Menu groups with `extra` are open-ended: `n` picks are included and each one past that costs `extra` (Pupusa Meal $4.50, Country $4.50 since Dec 30, 2026). They add a `{fee:true}`
  price line to `mods`, which kitchen and order screens skip. A `'g'` third value on a drink option marks a glass bottle.
- **DoorDash:** already connected inside Square. The worker's `scheduled()` (Cloudflare cron, every minute) searches Square for orders whose source is DoorDash and saves them as
  `orders/dd-<square id>` with `source:'doordash'`, `type:'DoorDash'`, `pay:'doordash'`, `status:'new'`, so they show red in the kitchen. Canceled in Square = voided here.
  Opening `<worker>/doordash` runs one check by hand. Open staff screens also call it every 20 seconds (`askDoorDash`), and it reports when the timer last ran (`timerLastRan`). They get their own line in Sales, outside the totals. No DoorDash button on the register, on purpose.
- `GET <worker>/` shows `build`: compare with `BUILD` in `worker/worker.js` to see if the live server is up to date.
- Kitchen ticket colors (`kKind`): DoorDash red, to go / pickup / phone green, for here blue. The clock shows the wait: yellow over 10 min, white with red over 15.

## Payments
- Counter: the sale is saved first as `orders/{id}` with `status:'paying'` and `sq:{state,amt,tip,at,ord}`, then the Square app opens (`square-commerce-v1://`) with `SLP:<state>` in the note.
  iPadOS always sends Square's answer to **Safari**, never to the home screen app, so nothing depends on it: the app asks the worker (`GET /settle?state=`), which finds the payment at Square
  by that note or by transaction id and moves the sale to `cooking`. The worker cron does the same every minute. Safari shows a "go back to the app" page (`SQ.landing`).
  Screens must ignore `status:'paying'` (filtered in `subscribeDay`). Our total includes the tip; a tip added inside Square is added on top of ours. `clear_default_fees` keeps Square from adding tax twice.
- Online: Square Web Payments SDK card form in the store checkout → `worker` `/pay`. Off until `square-config.js` `workerUrl` is set.

- Store checkout: one attempt = one `key`. After a dropped connection the same request is sent again (`S.pend`, `sendPay`) and the worker returns the order it already made, so nobody is
  charged twice. The site sends the `total` it showed; the worker refuses to charge anything else. Site and worker both refuse orders outside `hours` in menu.js (Denver time).
- Launch switch: `open: true` in `square-config.js`. After changing it run `python3 tools/make_store_page.py index.html order.html`, or browsers keep the old setting for hours. Opened Dec 29, 2026. Before that the store shows "Opening soon" (test with `order.html?test`, which charges real cards in production).

## Rules of the road
- Commit small, pull before you push (`git pull --rebase`), never force-push.
- Test on an iPad-size screen (landscape) for POS and a phone for the store. No console errors.
- Keep the look: QSR-style POS (Barlow Condensed labels, color-family category rail), beachy white/blue/yellow store with the sun mascot. Customer pay screen: Lexend numbers, Fraunces headings, Nunito Sans body, no pixel/8-bit fonts on customer screens.

## App version
`tools/make_store_page.py` stamps `VER` in index.html; the first 4 characters show under the logo on the register. When the register comes back to the front with nothing on it, it reloads itself if the live page has a different stamp (`newVersion`). Always run the tool before pushing.

## Receipt printer
Star TSP143IV-UE on the counter (DHCP, firmware 2.2) uses CloudPRNT: every 5 s it asks `<worker>/cloudprnt` for `printJobs`. Settings page: `http://<printer ip>` > CloudPRNT.
The Server URL is **http**, not https, on purpose: this printer cannot make a TLS connection to workers.dev (tried TLS 1.2/1.3 and accept-all). Stev agreed to this on Dec 29, 2026. Tickets hold no card numbers, and `PRINT_KEY` only opens the print queue.
Offer only `image/png`: when text is offered too, it prints the text copy, without logo and with broken accents. `<worker>/cloudprnt/status` shows the last contact.
The review code on receipts (`img/review-qr.png`) opens Google's write-a-review box: `https://search.google.com/local/writereview?placeid=ChIJf_wJSgJhtYARmbUndBiwQIQ`. If it changes, raise the `?v=` in `ticketPng`.
Kitchen tickets show a count on every pick; with more than one of an item the counts are totals for the whole line ("Total to make").
Ticket pictures must be 1-bit black-and-white PNGs (`bwPng`): full-color ones fail on this printer once they are tall (511 Media Decoding Error), and the server then sends the plain text copy. `/cloudprnt/status` keeps the last error in `lastFail`.
The receipt logo (`img/receipt-logo.png`) is made from the color wordmark by `tools/make_receipt_logo.py`, at its exact print size; bump its `?v=` when it changes.
Own web address for the store: `worker/store.js` is a second Cloudflare Worker ("sabor-store") that shows only order.html at the restaurant's domain. The POS stays on the GitHub address on purpose (iPad app, staff sign-in, Square app link). Do not add a CNAME file or a custom domain in GitHub Pages: that would move the POS too. The domain must be in ALLOW_ORIGINS on sabor-pay.
Domain: saborlatinocafe.com (bought at Namecheap, nameservers sergi/sneh.ns.cloudflare.com, Cloudflare free plan). `saborlatinocafe.com/*` and `www.saborlatinocafe.com/*` are Worker routes to sabor-store. The two proxied parking records in DNS (A and www CNAME) must stay: the routes only run on proxied records.
DoorDash status and due time: the server copies Square's due time to `order.due` (driver time, else pickup, else delivery) and keeps the step the same on both sides (`ddSync` in the worker; new/cooking/ready/done = PROPOSED/RESERVED/PREPARED/COMPLETED). The POS calls `/ddstatus?id=` after a tap; the every-minute run is the backup. Never moves anything backwards, and "completed" in Square only clears a ticket that is already ready. `/doordash` shows `newest`: the times and states Square sent for the latest DoorDash order.

## Dec 29, 2026 (late): website tabs, one ring per card sale
- `menu.js` has two groupings: `sections` (register buttons) and `webSections` (online store tabs: Desserts, then Sides, are split there). Item numbers on tickets follow `sections`.
- An order sent from a register beeps once on that register, when its "sent to the kitchen" pop-up opens (`SQ.mine` stops the arrival ring there). Kitchen, other screens, online and DoorDash orders ring in full. The Safari page that shows Square's answer never rings (`SQ.away`). Sound plays through an <audio> tag first (survives the trip to the Square app), then Web Audio, else on the next tap.
- `worker/worker.js` was rebuilt only because menu.js is inside it; prices did not change, so the live worker (688b8dac) does not need a new paste for this.

## Dec 29, 2026 (evening): low stock counts
- Item status pop-up (Menu tab, Manage items, or press and hold a tile) has **Low stock**: set how many are left.
- Stored in `config/stock` = `{left: {itemId: n}, holds: {orderId: {at, take}}}`, apart from `config/main` so saving settings never overwrites a count. Every change is a transaction (`stkTx` on the POS, `fb.stock` in the worker).
- Counts are taken when an order is saved, which for cards is before Square opens or the card is charged. Canceled, declined and voided orders give them back once. At 0 the item shows sold out by itself.
- The worker also refuses items marked sold out, sold out today, hidden online or disabled (it used to read only the old `soldOut` list).
- DoorDash is not counted: its menu lives in DoorDash/Square, so mark the item out there too.

## Dec 29, 2026 (evening): split cash + card
- **Split** next to Print quote, and a link in "Take payment" on the Orders tab. One cash part and one card part. The card part must be at least $1.
- A split order is `pay: 'card'` plus `cashPart` (cents). `total` is the full order with tip; the card was charged `total - cashPart`. In `sq`, `amt` is what Square charges and `cash` is the cash part, so the server can rebuild the total.
- Sales, receipts and the monthly spreadsheet count both parts.
- Live payment server build: 86e885a1.

## Dec 29, 2026 (6 PM): prices
- The 1% increase was undone. Every menu item is now its original price plus $0.25. Add-ons (glass bottle swap, extra pupusas, extra side, specialty flavor +$1) did not change.
- Live payment server build: 56b396fe. Prices live in both the site and the server, so always deploy the two together: with different menus the server refuses the order (nothing is charged).

## Dec 29, 2026 (6:30 PM): prices end in 0 or 5 with tax
- Each menu item was raised by the fewest cents (0 to 7) so that price + 7.75% tax ends in 0 or 5. When adding or changing a price, keep that: `(p + Math.round(p * 7.75 / 100)) % 5 === 0`. A new tax rate means redoing every price.
- It holds for one item at a time. Orders with several items or add-ons are taxed on the subtotal, so their totals can end in other digits.
- Live payment server build: ef188a31.

## Dec 29, 2026 (evening): receipt view in Sales
- Tapping an order in the Sales list (or its View button) opens `showReceipt(o)` in `#rcDlg`: the same text the printer uses (`receipt(o)`) next to the times, tip, payment and customer details. Read only. Works for past days too.
- Kitchen screen: time of day next to the title (`kNow`), and each ticket shows the time it was ordered. The running clock on the ticket is still the wait.

## Dec 30, 2026: extras, shakes, onion rings, register-only sides
- Combo drinks (`sd`, `sd16`, `glc`): banana or strawberry milkshake for +$3.50. Coconut milk (coconut, mango or strawberry) for +$4.00 since Jan 1, 2027. Kids drinks (`kidd`) have the shakes and coconut milk too, same prices. The 2 Pupusas + Horchata combo (`f2z`) takes extra pupusas at $4.50 each, like the Country Combo. That menu's payment server is BUILD = '993d7416'. New choices go at the END of a list, since saved tickets keep choices by position.
- Combos have an optional onion ring swap for their side, +$2 (`rgf` fries, `rgh` hash brown, `rgp` plantains).
- Ingredients tab: Extra on Bacon is +$2.75, on a patty +$2, on the Jalapeño Smashed patty +$5 (`extraOf` in menu.js). Other extras are free. They become priced `mods` named "EXTRA ...".
- **Extras** is its own section on the register and tab on the website (bacon, rice, rice + beans, 2 eggs, avocado, queso fresco, sour cream, tortilla, lime). Stev's rule: only extras with a photo go in it (so no patties until there are patty photos). Prices: the Square price plus $0.25, rounded up so the price with tax ends in 0 or 5; bacon is $2.75 flat, as asked. `posOnly: true` on an item still hides it online (nothing uses it now).
- Add-on prices are the exact amounts Stev gave, so they do not follow the 0-or-5-with-tax rule.
- Live payment server for this menu: BUILD = '7d91e9f2'.

## Dec 30, 2026: discounts and gift certificates (register only)
- `DISCS` and `GIFTS` in index.html hold the lists. The free items follow the current menu price. Percent discounts apply first, then dollar amounts, never below $0; each percent only once. Discounts come off food before tax and never off a gift certificate being sold.
- Order fields: `sub` = food after discounts, `disc` = [{id, name, amt}], `giftSold` = certificates sold (no tax, not in sales), `gift` = certificate money used on this order, `giftFace` = value handed in, `giftLeft` = balance printed on the receipt, `total` = what is still paid in cash or card. So sub + tax + tip + giftSold - gift = total.
- `pay: 'free'` = discounts covered it all. `pay: 'gift'` = a certificate covered it all. A certificate line has `gift: true`; an order with only those goes straight to `done`, so the kitchen never sees it (also in the worker's `settle`).
- An order sent earlier (phone) can redeem a certificate from Take payment. Paper only: no codes, nothing tracked.
- Extra pupusa on the Country Combo is $4.50 (Stev, Dec 30). DoorDash prices = these prices +25%, set in Square's DoorDash settings, not here.
- Kitchen screen (Jan 1, 2027): drinks are back, in small type: drink items at the end of the ticket (`li.kdrink`), combo drink picks under the side (`.kdk`). A combo still lists its side (`kSide`). An order with only drinks does not reach the kitchen screen; it stays in Orders. A change to drinks alone does not ring the kitchen. DoorDash lines are matched by name.
- Kitchen layout: one slim row on top (clock, counts, ready orders, sound), color key at the bottom. When every order fits in one row the boxes run the full height of the screen (`kFit`, `.kgrid.one`). Everything listed under an item (flavors, eggs, sides) is 16px, drinks 14px, NO/EXTRA tags 17px; item names 26px.
- Sales → "Net sales" (Venta neta): worker `GET /deposits?day=` (staff only: the caller's Firebase token must be able to read `nums/`). Adds up Square payments for 7 days minus processing fees and refunds, leaves out cash and DoorDash, and lists Square's payouts. Fees Square has not posted yet are estimated (2.6% + 15¢, online 2.9% + 30¢) and marked ≈. Test: deptest checks it against the real Dec 29, 2026 deposit.
- The Orders screen (where orders land) is dark like the kitchen with large type (`#v-orders` rules); the register stays light. The phone order tab is labeled Mobile / Móvil in the top bar.
- Net sales panel (Dec 30): big number = Square card payments - Square's fee - refunds - sales tax on card orders (`cardTax`, from this POS's orders). Tips are still in it and shown in the note. A `*` marks days when Square has card money this POS did not ring up, so that tax is unknown. The Sales screen is dark (`#v-sales`).
- Sales → "Taxes owed and paid out" (Dec 30): this week / last week / this month / last month (or the ones around the picked day). Taxes owed = all tax on paid orders from this POS (`dayTax`: cards, cash, certificates; not DoorDash). Paid out = Square payouts sent in that period. Square's records are fetched 7 days at a time (`askSquare`) and older weeks are kept in memory.
- Worker build cab19485 (live Dec 30) has `taxedOrders` in `/deposits`: `tax`, `taxCash` and `tipsSq` per day, for sales rung up in Square itself. If a day comes back without those fields the site shows a `*` on it.
- `sales.html` = phone app with only Sales, for the owners. It is GENERATED from index.html by `tools/make_store_page.py` (switch `SALES_APP`), so never edit it by hand. Same staff sign-in, no order sound, no printing. `sales-sw.js` (stores nothing) is there because Samsung Internet will not offer to install without a service worker. `pos.webmanifest` has scope `./index.html` so an installed POS does not swallow sales.html. Has its own `sales.webmanifest` and `img/sales-icon-*.png`. Use the GitHub Pages address: saborlatinocafe.com does not serve it.
- `Sabor-Sales.apk` = Android app (package com.saborlatino.sales, source in `android/`): a thin shell that opens sales.html, so page changes reach it by themselves. The signing key is NOT in the repo and must never be. A build signed with another key needs the old app uninstalled first.

## Dec 30, 2026 (evening): edit an unpaid order
- Orders tab: press and hold an order that is not paid yet > **Edit** (next to Print ticket). It opens in the register (`S.edit`, `editStart` / `editSave` / `editEnd`): name, phone (call-ins), items, discounts. Save changes, Save + take payment, or Cancel. A half-rung sale waits in `S.edit.keep` and comes back.
- Saving is one transaction that refuses if the order got paid meanwhile. Editing is also refused while a card payment for it is open at Square (`cardOpen`), because Square is charging the old total.
- Kitchen: lines carry `added` (how many) and `chg` (changed, not new), the order gets `editedAt`, and kitchen screens ring again only when food changed. An order already Ready or Completed goes back to the kitchen with `addOnly: true`: its ticket shows only the added food, with its own clock. Drinks alone do not send it back.
- Low stock counts are swapped in one step (`stkSwap`).

## Dec 30, 2026 (night): Chorizo Burrito replaces BagelMania
- `chorizo` $5.75 and `chorizo-c` $10.30 (hash brown + drink) took the place of the two bagel items in menu.js, es.js, the ingredient lists in index.html and `img/`. Same swap in Square (4 items and their ingredient list), which feeds DoorDash.
- Live payment server for this menu: BUILD = 'a29f1423'. The site and the worker must carry the same menu.
- Extra Chorizo is +$2 (`extraOf`), Stev, Dec 30.
- iPad home screen app: uses `pos-ipad.webmanifest` (scope = the whole folder), picked by a small script in the head of index.html. The icon can open `/SaborLat2/` without `index.html`; with the Android scope (`./index.html`) that address is outside the app and iPadOS shows the Safari bar.

## Dec 30, 2026 (night): website promo and hours
- First Featured card is the Chorizo Burrito flyer (`img/feat-chorizo.jpg`). `flyer: true` in `M.featured` = a 5:7 poster that already says NEW, so the site leaves its own NEW tag off.
- "Our Hours" section above the footer (`#hours`, `renderHours`): built from `M.hours`; one box per day, today's box is yellow (Stev likes that). The structured data hours in `tools/make_store_page.py` are typed separately.
- Footer has the Facebook link (page id 61574975421792).
- Only `featured` changed in menu.js, no prices, so the live worker (a29f1423) does not need a new paste.
- The website, language pop-up, customer screen and staff sign-in use `img/logo.png` (full logo with "Cafe & Pupuseria", Stev's pick). `img/wordmark.png` stays only as the source of the receipt logo.
- Register tiles show the TV menu board number (`BOARD` in index.html), not letter codes. When a board number changes, change it there.
- DoorDash in Sales (Jan 1, 2027, Stev): the day's sales total includes DoorDash after its cut; it also has its own panel (`ddHTML`), a column in Last 7 days and a row in the week/month cards. It must stay OUT of Net sales, Total deposit, taxes and Paid out. Square does not send DoorDash's commission, so the cut is a percent of the food before tax (`ddPct`: 15/25/30 buttons, saved in `archive/ddcut`, staff only). Until someone picks one it is 25% and shown with ≈. No change to the payment server.
