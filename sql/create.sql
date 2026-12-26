-- CREATE USER 'synshop'@'localhost' IDENTIFIED BY 'CHANGME';

DROP DATABASE IF EXISTS shopid;
CREATE DATABASE shopid;
GRANT ALL PRIVILEGES ON shopid.* TO 'synshop'@'localhost' WITH GRANT OPTION;

create table `shopid`.`members` (
  stripe_id varchar(255) NOT NULL PRIMARY KEY UNIQUE,
  member_status ENUM('ACTIVE','INACTIVE') NOT NULL DEFAULT "ACTIVE",
  is_vetted ENUM('VETTED','NOT VETTED') NOT NULL DEFAULT "NOT VETTED",
  full_name varchar(255),
  email varchar(255),
  discord_username varchar(255),
  locker_num varchar(255),
  led_color varchar(255) DEFAULT "#000000,#000000",
  mobile varchar(25),
  emergency_contact_name varchar(255),
  emergency_contact_mobile varchar(25),
  last_seen_in_stripe TIMESTAMP NULL DEFAULT NULL,
  vetting_doc MEDIUMBLOB,
  waiver_auth0_sub varchar(255),
  waiver_dob varchar(255),
  waiver_esign_consent varchar(255),
  waiver_sha256 varchar(255),
  waiver_signed_at varchar(255),
  waiver_signed_ip varchar(255),
  waiver_signed_name varchar(255),
  waiver_user_agent text,
  waiver_version varchar(255),
  created_on TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  changed_on TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

create table `shopid`.`stripe_cache` (
  stripe_id varchar(255) unique,
  created_on varchar(255),
  email varchar(255),
  full_name text,
  discord_username varchar(25),
  last_payment_status varchar(255),
  subscription_id varchar(255),
  subscription_description varchar(255),
  subscription_status varchar(255),
  subscription_created_on varchar(255),
  coupon varchar(255),
  coupon_percent_off decimal(5,2),
  waiver_auth0_sub varchar(255),
  waiver_dob varchar(255),
  waiver_esign_consent varchar(255),
  waiver_sha256 varchar(255),
  waiver_signed_at varchar(255),
  waiver_signed_ip varchar(255),
  waiver_signed_name varchar(255),
  waiver_user_agent text,
  waiver_version varchar(255)
);

create table `shopid`.`event_log` (
  event_id int NOT NULL PRIMARY KEY AUTO_INCREMENT,
  stripe_id varchar(255) NOT NULL,
  rfid_token_hex varchar(255) NOT NULL,
  created_on TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  event_type ENUM('DOOR_SWIPE','BADGE_SWIPE','MANUAL_SWIPE','ACCESS_ATTEMPT','ACCESS_GRANT','ACCESS_DENY','MISSING_BADGE','MISSING_ACCOUNT') DEFAULT 'BADGE_SWIPE',
  reader_id int,
  rfid_token_comment varchar(255)
);

CREATE TABLE `shopid`.`rfid_tokens` (
  eb_id int DEFAULT NULL,
  stripe_id varchar(255),
  eb_status ENUM('ACTIVE','INACTIVE') NOT NULL DEFAULT "ACTIVE",
  rfid_token_hex varchar(255) NOT NULL PRIMARY KEY,
  rfid_token_comment varchar(255),
  status ENUM('ASSIGNED','UNASSIGNED','LOST','BROKEN') NOT NULL DEFAULT "UNASSIGNED",
  created_on TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  changed_on TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE `shopid`.`admins` (
  email varchar(50) NOT NULL PRIMARY KEY UNIQUE
);

-- Badge types: skills, certifications and licenses an admin can give a member.
-- To add a new type, insert a row; sort_order sets where it's listed.
CREATE TABLE `shopid`.`badges` (
  badge_id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name varchar(100) NOT NULL UNIQUE,
  description varchar(255),
  sort_order INT NOT NULL DEFAULT 0,
  created_on TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Which members hold which badges, and who gave it to them
CREATE TABLE `shopid`.`member_badges` (
  stripe_id varchar(255) NOT NULL,
  badge_id INT NOT NULL,
  awarded_by varchar(255),
  awarded_on TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (stripe_id, badge_id),
  FOREIGN KEY (badge_id) REFERENCES `shopid`.`badges` (badge_id)
);

INSERT INTO `shopid`.`badges` (name, description, sort_order) VALUES
  ('VCarve Pro License', 'Has one of the shop''s VCarve Pro license seats assigned to them', 10),
  ('Laser Cutting Mentor', 'Can help other members with the laser cutters', 20),
  ('3D Printing Mentor', 'Can help other members with the 3D printers', 30),
  ('Autodesk Fusion Mentor', 'Can help other members with Autodesk Fusion', 40),
  ('ShopBot CNC Mentor', 'Can help other members with the ShopBot CNC', 50),
  ('Danger Room Tool Certified', 'Signed off to use the Danger Room tools', 60);

create table `shopid`.`kv_store` (
	k varchar(255) NOT NULL PRIMARY KEY UNIQUE,
  v varchar(255),
	created_on TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
	changed_on TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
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
