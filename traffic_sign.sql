-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Feb 28, 2025 at 10:15 AM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `traffic_sign`
--

-- --------------------------------------------------------

--
-- Table structure for table `driving_licenses`
--

CREATE TABLE `driving_licenses` (
  `dl_id` int(11) NOT NULL,
  `user_id` int(11) DEFAULT NULL,
  `issue_date` date DEFAULT curdate(),
  `expiry_date` date DEFAULT NULL,
  `status` enum('Active','Expired','Revoked') DEFAULT 'Active',
  `driving_license_no` varchar(255) NOT NULL,
  `contact_no` varchar(10) NOT NULL,
  `state` varchar(20) NOT NULL,
  `llr_no` varchar(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `driving_licenses`
--

INSERT INTO `driving_licenses` (`dl_id`, `user_id`, `issue_date`, `expiry_date`, `status`, `driving_license_no`, `contact_no`, `state`, `llr_no`) VALUES
(13, 5, '2025-02-27', '2034-12-30', 'Active', 'KA0149041669830', '9669669663', 'Karnataka', 'KA2407');

-- --------------------------------------------------------

--
-- Table structure for table `driving_test`
--

CREATE TABLE `driving_test` (
  `test_id` int(11) NOT NULL,
  `learner_id` int(11) DEFAULT NULL,
  `rto_officer_id` int(11) DEFAULT NULL,
  `test_date` date DEFAULT NULL,
  `test_time` time DEFAULT NULL,
  `status` enum('Scheduled','Completed','Passed','Failed') DEFAULT 'Scheduled',
  `score` int(11) DEFAULT NULL,
  `remarks` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `driving_test`
--

INSERT INTO `driving_test` (`test_id`, `learner_id`, `rto_officer_id`, `test_date`, `test_time`, `status`, `score`, `remarks`) VALUES
(4, 39, 3, '2025-02-28', '10:00:00', 'Passed', 90, 'NIL');

-- --------------------------------------------------------

--
-- Table structure for table `learner_licenses`
--

CREATE TABLE `learner_licenses` (
  `ll_id` int(11) NOT NULL,
  `user_id` int(11) DEFAULT NULL,
  `application_date` datetime DEFAULT current_timestamp(),
  `status` enum('Pending','Approved','Rejected') DEFAULT 'Pending',
  `LLR_no` varchar(255) NOT NULL,
  `LLR_issue_date` date NOT NULL,
  `LLR_expiry_date` date NOT NULL,
  `RTO_name` varchar(20) NOT NULL,
  `State` varchar(20) NOT NULL,
  `Email` varchar(255) NOT NULL,
  `contact_no` varchar(10) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `learner_licenses`
--

INSERT INTO `learner_licenses` (`ll_id`, `user_id`, `application_date`, `status`, `LLR_no`, `LLR_issue_date`, `LLR_expiry_date`, `RTO_name`, `State`, `Email`) VALUES
(16, 5, '2025-02-27 10:44:53', 'Pending', 'KA2407', '2025-02-27', '2025-06-27', 'Puttur', 'Karnataka', 'anas@gmail.com'),
(38, 8, '2025-02-27 22:39:21', 'Approved', 'KA7521', '2025-02-27', '2025-06-27', 'Melkar', 'Karnataka', 'devesh@gmail.com'),
(39, 9, '2025-02-27 22:56:12', 'Pending', 'KA6884', '2025-02-27', '2025-08-27', 'Surathkal', 'Karnataka', 'lena@gmail.com');

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `user_id` int(11) NOT NULL,
  `name` varchar(255) NOT NULL,
  `email` varchar(255) NOT NULL,
  `password` varchar(255) NOT NULL,
  `role` enum('Admin','Staff','User') NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `otp` int(11) DEFAULT NULL,
  `otp_expiry` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`user_id`, `name`, `email`, `password`, `role`, `created_at`, `otp`, `otp_expiry`) VALUES
(1, 'Deepa', 'deepa@gmail.com', '$2b$10$HQWQytRsfTMATb0iQ1F7Te0t0V2Op9.jqpQXczNePdwwkiu1czAiS', 'User', '2025-02-09 23:09:55', NULL, NULL),
(2, 'admin', 'admin@gmail.com', '$2b$10$8BuSs9IQo07YvSHvG95loO7AOh5RH/KlmOXiNUMNDGqPBvSWH/L/K', 'Admin', '2025-02-09 23:10:55', NULL, NULL),
(3, 'staff', 'staff@gmail.com', '$2b$10$Vj79j6HGSQMRLNsQ2rUVKOXnxGti93ngCLaZbfZb1lJ.PhG.M4BP6', 'Staff', '2025-02-14 09:43:11', NULL, NULL),
(4, 'test', 'test@gmail.com', '$2b$10$X9vMJB37Zapk58ejFBmlSe71tO2AJe/UU5MbEIpV.ityih9K8bSL2', 'User', '2025-02-19 05:03:47', NULL, NULL),
(5, 'anas', 'anas@gmail.com', '$2b$10$XZTVKOEAzg8QMjX.9qnQj.R..j.kgafkOmTlZOgEQInhZ3xIBSXfq', 'User', '2025-02-26 09:56:01', NULL, NULL),
(6, 'devesh', 'devesh10@gmail.com', '$2b$10$2wHfuKjbmFjRAce8HU0Cm.E0kWQDiSGRjGZCHawwWHuUU16EjxHTq', 'User', '2025-02-27 08:48:39', NULL, NULL),
(7, 'John Doe', 'john@gmail.com', '$2b$10$9H8c18kkEHhkIgp92dRr6OXaQtnB9illdhA5nzdS.1l38ga7qYnPi', 'User', '2025-02-27 08:48:53', NULL, NULL),
(8, 'devesh', 'devesh@gmail.com', '$2b$10$5AjBk.8NKDlf9SmIKy3VLegYsKzNhd18DkY58sklmpZnqjZJsMCk6', 'User', '2025-02-27 08:51:18', NULL, NULL),
(9, 'lena', 'lena@gmail.com', '$2b$10$KAODfYI6e2c8J7soMqskUus1A2qWzqkBXuuFnVtCLYJIN4vl4Rqq.', 'User', '2025-02-27 17:19:49', NULL, NULL);

-- --------------------------------------------------------

--
-- Table structure for table `vehicles`
--

CREATE TABLE `vehicles` (
  `vehicle_id` int(11) NOT NULL,
  `vehicle_number` varchar(20) NOT NULL,
  `owner_id` int(11) DEFAULT NULL,
  `model` varchar(100) DEFAULT NULL,
  `vehicle_type` varchar(50) DEFAULT NULL,
  `chassis_number` varchar(50) NOT NULL,
  `color` varchar(30) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `vehicles`
--

INSERT INTO `vehicles` (`vehicle_id`, `vehicle_number`, `owner_id`, `model`, `vehicle_type`, `chassis_number`, `color`) VALUES
(1, 'KA21Z100', 1, 'Alto K10', 'Four Wheeler', '2626459', 'BLUE'),
(2, 'KA21Z250', 1, 'Omni', 'Four Wheeler', '25482628', 'White'),
(4, 'KA21Z999', 6, 'BMW', 'Two Wheeler', '154823', 'Black'),
(5, 'ka21z963', 5, 'OMNI', 'Four Wheeler', '576454', 'BLUE'),
(6, 'KA19M3693', 7, 'Alto K10', 'Four Wheeler', '576454', 'BLUE'),
(7, 'KA1MM321', 3, 'AUDI', 'Four Wheeler', '32103210', 'Black');

--
-- Audit log and expiry reminders (see migrations/003)
--

CREATE TABLE `audit_log` (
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

CREATE TABLE `expiry_reminders` (
  `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `entity` varchar(30) NOT NULL,
  `entity_id` int(11) NOT NULL,
  `expiry_date` date NOT NULL,
  `days_before` int(11) NOT NULL,
  `sent_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `one_per_stage` (`entity`, `entity_id`, `expiry_date`, `days_before`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Indexes for dumped tables
--

--
-- Indexes for table `driving_licenses`
--
ALTER TABLE `driving_licenses`
  ADD PRIMARY KEY (`dl_id`),
  ADD KEY `user_id` (`user_id`),
  ADD KEY `fk_llr_no` (`llr_no`);

--
-- Indexes for table `driving_test`
--
ALTER TABLE `driving_test`
  ADD PRIMARY KEY (`test_id`),
  ADD KEY `learner_id` (`learner_id`),
  ADD KEY `rto_officer_id` (`rto_officer_id`);

--
-- Indexes for table `learner_licenses`
--
ALTER TABLE `learner_licenses`
  ADD PRIMARY KEY (`ll_id`),
  ADD UNIQUE KEY `unique_LLR_no` (`LLR_no`),
  ADD KEY `user_id` (`user_id`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`user_id`);

--
-- Indexes for table `vehicles`
--
ALTER TABLE `vehicles`
  ADD PRIMARY KEY (`vehicle_id`),
  ADD UNIQUE KEY `vehicle_number` (`vehicle_number`),
  ADD KEY `owner_id` (`owner_id`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `driving_licenses`
--
ALTER TABLE `driving_licenses`
  MODIFY `dl_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=15;

--
-- AUTO_INCREMENT for table `driving_test`
--
ALTER TABLE `driving_test`
  MODIFY `test_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `learner_licenses`
--
ALTER TABLE `learner_licenses`
  MODIFY `ll_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=40;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `user_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=10;

--
-- AUTO_INCREMENT for table `vehicles`
--
ALTER TABLE `vehicles`
  MODIFY `vehicle_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=8;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `driving_licenses`
--
ALTER TABLE `driving_licenses`
  ADD CONSTRAINT `driving_licenses_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_llr_no` FOREIGN KEY (`llr_no`) REFERENCES `learner_licenses` (`LLR_no`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Constraints for table `driving_test`
--
ALTER TABLE `driving_test`
  ADD CONSTRAINT `driving_test_ibfk_1` FOREIGN KEY (`learner_id`) REFERENCES `learner_licenses` (`ll_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `driving_test_ibfk_2` FOREIGN KEY (`rto_officer_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL;

--
-- Constraints for table `learner_licenses`
--
ALTER TABLE `learner_licenses`
  ADD CONSTRAINT `learner_licenses_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE;

--
-- Constraints for table `vehicles`
--
ALTER TABLE `vehicles`
  ADD CONSTRAINT `vehicles_ibfk_1` FOREIGN KEY (`owner_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
