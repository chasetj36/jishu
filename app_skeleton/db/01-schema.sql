CREATE DATABASE IF NOT EXISTS jishu
    CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE jishu;

CREATE TABLE IF NOT EXISTS accounts (
    account VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    user_id VARCHAR(40) NOT NULL UNIQUE,
    display_name VARCHAR(80) NOT NULL,
    password_hash VARCHAR(128) CHARACTER SET ascii NOT NULL,
    role ENUM('student', 'teacher') NOT NULL,
    class_name VARCHAR(80),
    current_semester VARCHAR(7) NOT NULL
) ENGINE = InnoDB;
