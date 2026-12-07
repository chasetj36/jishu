USE jishu;
START TRANSACTION;

INSERT INTO training_plans (plan_id, plan_name, required_credits)
VALUES ('PLAN-WARNING-DEMO', '虚构培养方案', 20.0)
ON DUPLICATE KEY UPDATE plan_id = training_plans.plan_id;

INSERT INTO student_training_plans (student_account, plan_id)
VALUES ('stu001', 'PLAN-WARNING-DEMO')
ON DUPLICATE KEY UPDATE student_account = student_training_plans.student_account;

INSERT INTO courses (course_id, course_name, credit, assessment)
VALUES ('C20260103', '大学物理', 4.0, '考试'),
       ('C20260104', '线性代数', 5.0, '考试')
ON DUPLICATE KEY UPDATE course_id = courses.course_id;

INSERT INTO course_offerings (offering_id, course_id, semester, teacher_account)
VALUES ('OF20260103', 'C20260103', '2026-01', 'tea001'),
       ('OF20260104', 'C20260104', '2026-01', 'tea001')
ON DUPLICATE KEY UPDATE offering_id = course_offerings.offering_id;

INSERT INTO enrollments (offering_id, student_account)
VALUES ('OF20260103', 'stu001'),
       ('OF20260103', 'stu003'),
       ('OF20260104', 'stu001')
ON DUPLICATE KEY UPDATE offering_id = enrollments.offering_id;

INSERT INTO scores (score_id, offering_id, student_account, score, status)
VALUES ('SCDEMOPHYS003', 'OF20260103', 'stu003', 79.25, 'auditing')
ON DUPLICATE KEY UPDATE score_id = scores.score_id;

COMMIT;
