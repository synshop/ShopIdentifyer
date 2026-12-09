-- Store the percent off of each member's coupon in stripe_cache, so the dashboard's
-- Free count can include members whose coupon is 100% off.
-- Run once against an existing database BEFORE deploying the code that uses this
-- column: the Stripe cache rebuild fails until it exists.
-- Nothing to backfill: the next stripe_cache rebuild fills it in

ALTER TABLE `shopid`.`stripe_cache`
  ADD COLUMN coupon_percent_off decimal(5,2) AFTER coupon;
