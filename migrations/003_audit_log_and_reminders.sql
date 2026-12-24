-- Who changed what, and which expiry reminders have been emailed.
-- Safe to run more than once.

-- No foreign keys: an entry must outlive the account that made it and the record
-- it describes, so the actor's name, email and role are copied in.
CREATE TABLE IF NOT EXISTS `audit_log` (
  `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `actor_id` int(11) DEFAULT NULL,
  `actor_name` varchar(255) DEFAULT NULL,
  `actor_email` varchar(255) DEFAULT NULL,
  `actor_role` varchar(20) DEFAULT NULL,
  `action` varchar(30) NOT NULL,
  `entity` varchar(30) NOT NULL,
  `entity_id` int(11) DEFAULT NULL,
  `label` varchar(600) NOT NULL,
  `details` mediumtext DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `entity` (`entity`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- The expiry date is part of the key, so a renewed license gets fresh reminders.
CREATE TABLE IF NOT EXISTS `expiry_reminders` (
  `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `entity` varchar(30) NOT NULL,
  `entity_id` int(11) NOT NULL,
  `expiry_date` date NOT NULL,
  `days_before` int(11) NOT NULL,
  `sent_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `one_per_stage` (`entity`, `entity_id`, `expiry_date`, `days_before`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
