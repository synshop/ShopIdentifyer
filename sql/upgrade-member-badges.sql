-- Member badges (VCarve Pro license, Mentor badges, tool certifications).
-- Run once against an existing database before deploying the code that uses these tables.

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
