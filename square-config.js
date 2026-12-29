// Square IDs. These are safe to be public. The secret access token never goes in this website.
window.SQUARE = {
  appId: 'sq0idp-0TaTnwW6u8qB_441C3lUDQ',          // production application ID
  locationId: 'LP0SXQS687XTR',                     // production location
  sandboxAppId: 'sandbox-sq0idb-OEM9LafQs-PCqmn6CSVyrw',
  sandboxLocationId: 'LVHBBZ4GQ5X4Z',
  env: 'production',                               // 'sandbox' = fake test cards, 'production' = real money
  open: true,                                      // true on launch day: shows the card form to every customer
  workerUrl: 'https://sabor-pay.stevenabregolol.workers.dev'                                  // the helper server address; online card payments stay off until this is set
};
