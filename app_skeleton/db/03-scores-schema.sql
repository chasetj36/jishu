USE jishu;

CREATE TABLE IF NOT EXISTS semesters (
    semester VARCHAR(7) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS courses (
    course_id VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    course_name VARCHAR(100) NOT NULL,
    credit DECIMAL(4,1) NOT NULL,
    assessment VARCHAR(30) NOT NULL,
    CONSTRAINT positive_credit CHECK (credit > 0)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS course_offerings (
    offering_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    course_id VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    semester VARCHAR(7) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    teacher_account VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    UNIQUE (course_id, semester),
    FOREIGN KEY (course_id) REFERENCES courses (course_id),
    FOREIGN KEY (semester) REFERENCES semesters (semester),
    FOREIGN KEY (teacher_account) REFERENCES accounts (account)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS enrollments (
    offering_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    student_account VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    PRIMARY KEY (offering_id, student_account),
    FOREIGN KEY (offering_id) REFERENCES course_offerings (offering_id),
    FOREIGN KEY (student_account) REFERENCES accounts (account)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS scores (
    score_id VARCHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    offering_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    student_account VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    score DECIMAL(5,2) NOT NULL,
    status ENUM('auditing', 'published') NOT NULL,
    remark VARCHAR(120),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE (offering_id, student_account),
    FOREIGN KEY (offering_id, student_account) REFERENCES enrollments (offering_id, student_account),
    CONSTRAINT score_range CHECK (score BETWEEN 0 AND 100)
) ENGINE = InnoDB;
