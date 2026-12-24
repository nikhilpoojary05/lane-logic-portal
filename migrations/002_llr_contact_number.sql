-- Applicants now give a contact number on their learner license application;
-- it is copied onto the driving license that is issued when they pass.
-- Existing applications have no number (NULL). Safe to run more than once.
ALTER TABLE `learner_licenses` ADD COLUMN IF NOT EXISTS `contact_no` varchar(10) DEFAULT NULL AFTER `Email`;
