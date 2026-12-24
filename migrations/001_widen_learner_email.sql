-- Learner license emails were limited to 20 characters, so longer addresses
-- failed to save. Run once against an existing traffic_sign database.
ALTER TABLE `learner_licenses` MODIFY `Email` varchar(255) NOT NULL;
