USE jishu;
START TRANSACTION;

INSERT INTO semesters (semester)
VALUES ('2025-02'), ('2026-01')
ON DUPLICATE KEY UPDATE semester = semesters.semester;

INSERT INTO courses (course_id, course_name, credit, assessment)
VALUES ('C20250201', '大学英语', 3.0, '考试'),
       ('C20260101', '高等数学', 4.0, '考试'),
       ('C20260105', '离散数学', 3.0, '考试')
ON DUPLICATE KEY UPDATE course_id = courses.course_id;

INSERT INTO course_offerings (offering_id, course_id, semester, teacher_account)
VALUES ('OF20250201', 'C20250201', '2025-02', 'tea001'),
       ('OF20260101', 'C20260101', '2026-01', 'tea001'),
       ('OF20260105', 'C20260105', '2026-01', 'tea002')
ON DUPLICATE KEY UPDATE offering_id = course_offerings.offering_id;

INSERT INTO enrollments (offering_id, student_account)
VALUES ('OF20250201', 'stu001'),
       ('OF20260101', 'stu001'),
       ('OF20260101', 'stu002'),
       ('OF20260105', 'stu003')
ON DUPLICATE KEY UPDATE offering_id = enrollments.offering_id;

INSERT INTO scores (score_id, offering_id, student_account, score, status)
VALUES ('SCDEMO20250201', 'OF20250201', 'stu001', 81.25, 'published'),
       ('SCDEMO20260101', 'OF20260101', 'stu002', 76.50, 'published')
ON DUPLICATE KEY UPDATE score_id = scores.score_id;

COMMIT;
