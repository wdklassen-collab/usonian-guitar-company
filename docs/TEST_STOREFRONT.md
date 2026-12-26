# Test storefront

Develop on feature/storefront from main. Combine with the workshop on feature/rust-backend only for staging. Production requires separate authorization.

The test storefront is at https://test.usonianguitar.com/shop/. The listing wizard and paid test orders are at https://test.usonianguitar.com/shop/admin/. The Worker requires `USONIAN_TEST_SITE=1` and blocks storefront routes and APIs on the production hostnames. Checkout accepts only Stripe test keys and records only paid test sessions after webhook verification.

### Storage and Stripe setup

1. Create the D1 database `usonian-guitar-test-shop` and the private Standard R2 bucket `usonian-guitar-test-shop-media` in Cloudflare. R2 requires activation in the Cloudflare billing dashboard. Store the test database UUID in the **test Worker's build environment** as `USONIAN_TEST_SHOP_DB_ID`. The test deploy script binds both resources and applies the idempotent schema before deployment.
2. Set a runtime secret named `SHOP_ADMIN_PASSWORD` on `usonian-guitar-test`. Use at least 20 ASCII characters. The browser login username is `usonian`.
3. In a Stripe sandbox or test mode, configure an event destination at `https://test.usonianguitar.com/api/shop/webhook` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` as runtime secrets on the test Worker. Keep test customer and payment details fictional.
4. Add a test listing with a photo, one or more priced SKUs, and optional video. Publish it to the test shop, add it to the cart, and complete checkout with a Stripe test card. Confirm exactly one paid order appears in the dashboard.

The test checkout uses USD, collects a U.S. shipping address, and excludes shipping fees and sales tax. Catalog availability is managed per option. Stock counts, cross-marketplace inventory sync and live checkout are outside this test implementation.