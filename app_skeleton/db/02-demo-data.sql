USE jishu;

-- 全虚构账号，演示登录口令见 README。
INSERT INTO accounts (account, user_id, display_name, password_hash, role, class_name, current_semester)
VALUES
    ('stu001', 'SDEMOSTU001', '演示学生甲', '65+0yNUAXX+iakCP+X/ctQ==:LR1mEMWnTjyHTmPU5KYD+2fL4OHdJlZpuSbVy1oFi1k=', 'student', '演示一班', '2026-01'),
    ('stu002', 'SDEMOSTU002', '演示学生乙', '65+0yNUAXX+iakCP+X/ctQ==:LR1mEMWnTjyHTmPU5KYD+2fL4OHdJlZpuSbVy1oFi1k=', 'student', '演示二班', '2026-01'),
    ('stu003', 'SDEMOSTU003', '演示学生丙', '65+0yNUAXX+iakCP+X/ctQ==:LR1mEMWnTjyHTmPU5KYD+2fL4OHdJlZpuSbVy1oFi1k=', 'student', '演示一班', '2026-01'),
    ('tea001', 'DEMOTEA001', '演示教师甲', '+vE+E0PwoOE35J6u7GxbFg==:pIA5+Npw4+h+C1hDtvbabZlIjRslCgxGFMfWoPAEeB4=', 'teacher', NULL, '2026-01'),
    ('tea002', 'DEMOTEA002', '演示教师乙', '+vE+E0PwoOE35J6u7GxbFg==:pIA5+Npw4+h+C1hDtvbabZlIjRslCgxGFMfWoPAEeB4=', 'teacher', NULL, '2026-01')
ON DUPLICATE KEY UPDATE account = accounts.account;
