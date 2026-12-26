-- Record who did what: logins, onboarding, member edits, badge changes, RFID token
-- changes and offboarding. Shown in the Admin activity report.
-- Run once against an existing database before deploying the code that uses it.
-- Until this table exists, admin actions still work, but each one logs an error
-- instead of an entry.

CREATE TABLE `shopid`.`admin_log` (
  log_id int NOT NULL PRIMARY KEY AUTO_INCREMENT,
  created_on TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  admin_email varchar(255) NOT NULL,
  action varchar(64) NOT NULL,
  stripe_id varchar(255),
  rfid_token_hex varchar(255),
  details text,
  INDEX (stripe_id)
);
