USE jishu;

CREATE TABLE IF NOT EXISTS training_plans (
    plan_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    plan_name VARCHAR(100) NOT NULL,
    required_credits DECIMAL(6,1) NOT NULL,
    CONSTRAINT positive_required_credits CHECK (required_credits > 0)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS student_training_plans (
    student_account VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    plan_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    FOREIGN KEY (student_account) REFERENCES accounts (account),
    FOREIGN KEY (plan_id) REFERENCES training_plans (plan_id)
) ENGINE = InnoDB;
