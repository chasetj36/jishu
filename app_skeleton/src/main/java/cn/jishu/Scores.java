package cn.jishu;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Objects;
import java.util.TreeMap;
import java.util.TreeSet;
import java.sql.Types;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
class Scores {
    private static final DateTimeFormatter TIMESTAMP = DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm:ss");
    private static final BigDecimal GPA_DEDUCTION = BigDecimal.valueOf(5);
    private static final BigDecimal MAX_GPA = BigDecimal.valueOf(4);
    private static final BigDecimal PASSING_SCORE = BigDecimal.valueOf(60);
    private static final List<ScoreBand> SCORE_BANDS = List.of(
            new ScoreBand("90-100", 90), new ScoreBand("80-89", 80),
            new ScoreBand("70-79", 70), new ScoreBand("60-69", 60), new ScoreBand("0-59", 0));
    private static final String SAVED_SCORE = """
            SELECT s.score_id, o.course_id, o.semester, o.teacher_account,
                   s.student_account, a.display_name AS student_name, s.score, s.status, s.updated_at
            FROM scores s
            JOIN course_offerings o ON o.offering_id = s.offering_id
            JOIN accounts a ON a.account = s.student_account
            WHERE s.score_id = :scoreId
            """;

    private final JdbcClient jdbc;

    Scores(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public TeacherWorkbench workbench(Accounts.User teacher, String semester) {
        var rowsByCourse = jdbc.sql("""
                SELECT o.course_id, c.course_name, a.class_name,
                       COUNT(a.account) AS enrolled,
                       COUNT(CASE WHEN a.account IS NOT NULL AND s.score_id IS NULL THEN 1 END) AS pending_input,
                       COUNT(CASE WHEN s.status = 'auditing' THEN 1 END) AS pending_publish
                FROM course_offerings o
                JOIN courses c ON c.course_id = o.course_id
                LEFT JOIN enrollments e ON e.offering_id = o.offering_id
                LEFT JOIN accounts a ON a.account = e.student_account AND a.role = 'student'
                LEFT JOIN scores s ON s.offering_id = e.offering_id AND s.student_account = a.account
                WHERE o.teacher_account = :teacher AND o.semester = :semester
                GROUP BY o.course_id, c.course_name, a.class_name
                ORDER BY o.course_id, a.class_name
                """)
                .param("teacher", teacher.account())
                .param("semester", semester)
                .query((rs, index) -> new WorkbenchRow(rs.getString("course_id"), rs.getString("course_name"),
                        rs.getString("class_name"), rs.getInt("enrolled"), rs.getInt("pending_input"),
                        rs.getInt("pending_publish")))
                .list().stream().collect(Collectors.groupingBy(WorkbenchRow::courseId, LinkedHashMap::new,
                        Collectors.toList()));

        var classNames = new HashSet<String>();
        var courses = new ArrayList<WorkbenchCourse>();
        var todos = new ArrayList<WorkbenchTodo>();
        int pendingInput = 0;
        int pendingPublish = 0;
        for (var rows : rowsByCourse.values()) {
            var first = rows.get(0);
            var classes = rows.stream().map(WorkbenchRow::className).filter(Objects::nonNull).toList();
            classNames.addAll(classes);
            int enrolled = rows.stream().mapToInt(WorkbenchRow::enrolled).sum();
            int input = rows.stream().mapToInt(WorkbenchRow::pendingInput).sum();
            int publish = rows.stream().mapToInt(WorkbenchRow::pendingPublish).sum();
            courses.add(new WorkbenchCourse(first.courseId(), first.courseName(), classes, enrolled, input, publish));
            pendingInput += input;
            pendingPublish += publish;
            if (input > 0) {
                todos.add(new WorkbenchTodo("input", first.courseId(), first.courseName(), semester, input, enrolled));
            }
            if (publish > 0) {
                todos.add(new WorkbenchTodo("publish", first.courseId(), first.courseName(), semester, publish, enrolled));
            }
        }
        return new TeacherWorkbench(semester, courses.size(), classNames.size(), pendingInput, pendingPublish,
                List.copyOf(todos), List.copyOf(courses));
    }

    List<OfferingOption> entryOptions(Accounts.User teacher) {
        var options = new LinkedHashMap<String, OfferingOption>();
        jdbc.sql("""
                SELECT o.offering_id, o.course_id, c.course_name, o.semester, c.credit,
                       a.account, a.display_name, s.score_id, s.score,
                       COALESCE(s.status, 'unpublished') AS status
                FROM course_offerings o
                JOIN courses c ON c.course_id = o.course_id
                LEFT JOIN enrollments e ON e.offering_id = o.offering_id
                LEFT JOIN accounts a ON a.account = e.student_account AND a.role = 'student'
                LEFT JOIN scores s ON s.offering_id = e.offering_id AND s.student_account = a.account
                WHERE o.teacher_account = :teacher
                ORDER BY o.semester DESC, o.course_id, a.account
                """)
                .param("teacher", teacher.account())
                .query(row -> {
                    String offeringId = row.getString("offering_id");
                    OfferingOption option = options.get(offeringId);
                    if (option == null) {
                        option = new OfferingOption(row.getString("course_id"), row.getString("course_name"),
                                row.getString("semester"), row.getBigDecimal("credit"), new ArrayList<>());
                        options.put(offeringId, option);
                    }
                    String studentId = row.getString("account");
                    if (studentId != null) {
                        option.students().add(new StudentOption(studentId, row.getString("display_name"),
                                row.getString("score_id"), row.getString("status"), row.getBigDecimal("score")));
                    }
                });
        return List.copyOf(options.values());
    }

    @Transactional
    public SavedScore save(Accounts.User teacher, String courseId, String semester, String studentId,
                           BigDecimal score, String remark) {
        var offering = jdbc.sql("""
                SELECT offering_id, teacher_account
                FROM course_offerings WHERE course_id = :courseId AND semester = :semester
                """)
                .param("courseId", courseId)
                .param("semester", semester)
                .query((row, index) -> new Offering(row.getString("offering_id"), row.getString("teacher_account")))
                .optional().orElseThrow(() -> new Problem(404, "该学期没有这门课程的开设记录"));
        requireOwner(teacher, offering.teacherAccount());

        boolean enrolled = jdbc.sql("""
                SELECT EXISTS (
                    SELECT 1 FROM enrollments e JOIN accounts a ON a.account = e.student_account
                    WHERE e.offering_id = :offeringId AND e.student_account = :studentId AND a.role = 'student'
                )
                """)
                .param("offeringId", offering.id())
                .param("studentId", studentId)
                .query(Boolean.class)
                .single();
        if (!enrolled) {
            throw new Problem(404, "该学生未选修这门课程");
        }

        String scoreId = UUID.randomUUID().toString();
        try {
            jdbc.sql("""
                    INSERT INTO scores (score_id, offering_id, student_account, score, status, remark, updated_at)
                    VALUES (:scoreId, :offeringId, :studentId, :score, 'auditing', :remark, CURRENT_TIMESTAMP(6))
                    """)
                    .param("scoreId", scoreId)
                    .param("offeringId", offering.id())
                    .param("studentId", studentId)
                    .param("score", score)
                    .param("remark", remark)
                    .update();
        } catch (DuplicateKeyException duplicate) {
            throw new Problem(400, "该学生在本学期已有这门课程的成绩");
        }

        return findSaved(scoreId).data();
    }

    @Transactional
    public SavedScore publish(Accounts.User teacher, String scoreId) {
        jdbc.sql("SELECT score_id FROM scores WHERE score_id = :scoreId FOR UPDATE")
                .param("scoreId", scoreId)
                .query(String.class)
                .optional().orElseThrow(() -> new Problem(404, "成绩记录不存在"));
        var score = findSaved(scoreId);
        requireOwner(teacher, score.teacherAccount());
        if (score.data().status().equals("published")) {
            return score.data();
        }
        jdbc.sql("""
                UPDATE scores SET status = 'published', updated_at = CURRENT_TIMESTAMP(6)
                WHERE score_id = :scoreId AND status = 'auditing'
                """)
                .param("scoreId", scoreId)
                .update();
        return findSaved(scoreId).data();
    }

    private OwnedScore findSaved(String scoreId) {
        return jdbc.sql(SAVED_SCORE)
                .param("scoreId", scoreId)
                .query((row, index) -> new OwnedScore(row.getString("teacher_account"),
                        new SavedScore(row.getString("score_id"), row.getString("course_id"),
                                row.getString("student_account"), row.getString("student_name"),
                                row.getBigDecimal("score"), row.getString("status"),
                                row.getObject("updated_at", LocalDateTime.class).format(TIMESTAMP),
                                row.getString("semester"))))
                .optional().orElseThrow(() -> new Problem(404, "成绩记录不存在"));
    }

    @Transactional(readOnly = true)
    public StudentScores forStudent(Accounts.User student, String semester, String courseId,
                                    String sort, boolean descending) {
        var records = studentRecords(student, semester);
        Detail detail = courseId == null ? null : detail(student, courseId, records);

        var averages = studentAverages(records);

        Comparator<BigDecimal> direction = Comparator.naturalOrder();
        if (descending) {
            direction = direction.reversed();
        }
        var primary = sort.equals("credit") ? Comparator.comparing(ScoreItem::credit, direction)
                : Comparator.comparing(ScoreItem::score, Comparator.nullsLast(direction));
        var items = records.stream().map(StudentRecord::item)
                .sorted(primary.thenComparing(ScoreItem::semester, Comparator.reverseOrder())
                        .thenComparing(ScoreItem::courseId))
                .toList();
        return new StudentScores(semester, averages.score(), averages.gpa(), items, detail);
    }

    @Transactional(readOnly = true)
    public StudentOverview overview(Accounts.User student, String semester) {
        var records = studentRecords(student, semester);
        var averages = studentAverages(records);
        var published = records.stream().filter(record -> record.publishedAt() != null).toList();
        var latest = published.stream()
                .sorted(Comparator.comparing(StudentRecord::publishedAt).reversed()
                        .thenComparing(record -> record.item().courseId()))
                .limit(3)
                .map(record -> {
                    var item = record.item();
                    return new LatestScore(item.courseId(), item.courseName(), item.score(),
                            record.publishedAt().format(TIMESTAMP), item.teacherName(), item.credit(), item.grade());
                }).toList();
        var warning = warning(student, semester);
        var reminder = new OverviewReminder(warning.riskCourses().size(), warning.creditProgress().percent());
        return new StudentOverview(semester, records.size(), published.size(), records.size() - published.size(),
                averages.score(), averages.gpa(), latest, reminder);
    }

    private List<StudentRecord> studentRecords(Accounts.User student, String semester) {
        return jdbc.sql("""
                SELECT o.offering_id, o.course_id, c.course_name, a.display_name AS teacher_name,
                       c.credit, c.assessment, o.semester, COALESCE(s.status, 'unpublished') AS status,
                       CASE WHEN s.status = 'published' THEN s.score END AS visible_score,
                       CASE WHEN s.status = 'published' THEN s.updated_at END AS published_at
                FROM enrollments e
                JOIN course_offerings o ON o.offering_id = e.offering_id
                JOIN courses c ON c.course_id = o.course_id
                JOIN accounts a ON a.account = o.teacher_account
                LEFT JOIN scores s ON s.offering_id = e.offering_id AND s.student_account = e.student_account
                WHERE e.student_account = :account AND (:semester = 'all' OR o.semester = :semester)
                """)
                .param("account", student.account())
                .param("semester", semester)
                .query((row, index) -> {
                    var score = row.getBigDecimal("visible_score");
                    var item = new ScoreItem(row.getString("course_id"), row.getString("course_name"),
                            row.getString("teacher_name"), row.getBigDecimal("credit"), score,
                            score == null ? null : grade(score), score == null ? null : gpaPoint(score),
                            row.getString("semester"), row.getString("status"));
                    return new StudentRecord(row.getString("offering_id"), row.getString("assessment"), item,
                            row.getObject("published_at", LocalDateTime.class));
                })
                .list();
    }

    private static StudentAverages studentAverages(List<StudentRecord> records) {
        var averageScore = new WeightedAverage();
        var averageGpa = new WeightedAverage();
        for (var record : records) {
            var item = record.item();
            if (item.score() != null) {
                averageScore.include(item.score(), item.credit());
                averageGpa.include(item.gpaPoint(), item.credit());
            }
        }
        return new StudentAverages(averageScore.value(), averageGpa.value());
    }

    @Transactional(readOnly = true)
    public ScoreStatistics statistics(Accounts.User student) {
        String currentSemester = student.currentSemester();
        var gpaBySemester = new TreeMap<String, WeightedAverage>();
        int[] counts = new int[SCORE_BANDS.size()];
        for (var course : publishedCourses(student, null)) {
            gpaBySemester.computeIfAbsent(course.semester(), key -> new WeightedAverage())
                    .include(gpaPoint(course.score()), course.credit());
            if (currentSemester.equals(course.semester())) {
                for (int index = 0; index < SCORE_BANDS.size(); index++) {
                    if (course.score().compareTo(BigDecimal.valueOf(SCORE_BANDS.get(index).minimum())) >= 0) {
                        counts[index]++;
                        break;
                    }
                }
            }
        }
        var trend = gpaBySemester.entrySet().stream()
                .map(entry -> new SemesterGpa(entry.getKey(), entry.getValue().value())).toList();
        var distribution = new ArrayList<DistributionBucket>();
        for (int index = 0; index < SCORE_BANDS.size(); index++) {
            distribution.add(new DistributionBucket(SCORE_BANDS.get(index).label(), counts[index]));
        }
        return new ScoreStatistics(trend, List.copyOf(distribution), new Radar(List.of(), List.of()), currentSemester);
    }

    @Transactional(readOnly = true)
    public AcademicWarning warning(Accounts.User student, String semester) {
        var risks = new ArrayList<RiskCourse>();
        var creditedCourses = new HashSet<String>();
        BigDecimal earned = BigDecimal.ZERO;
        int publishedCourseCount = 0;
        for (var course : publishedCourses(student, semester)) {
            boolean passed = course.score().compareTo(PASSING_SCORE) >= 0;
            if (passed && creditedCourses.add(course.courseId())) {
                earned = earned.add(course.credit());
            }
            if (course.semester().equals(semester)) {
                publishedCourseCount++;
                if (!passed) {
                    risks.add(new RiskCourse(course.courseName(), course.score(), "high", course.courseId()));
                }
            }
        }
        risks.sort(Comparator.comparing(RiskCourse::score).thenComparing(RiskCourse::courseId));

        BigDecimal required = jdbc.sql("""
                SELECT p.required_credits
                FROM student_training_plans sp
                JOIN training_plans p ON p.plan_id = sp.plan_id
                WHERE sp.student_account = :account
                """)
                .param("account", student.account())
                .query(BigDecimal.class)
                .optional().orElse(null);
        BigDecimal percent = required == null ? null : earned.movePointRight(2)
                .divide(required, 2, RoundingMode.HALF_UP).min(BigDecimal.valueOf(100));
        var suggestions = risks.stream()
                .map(course -> course.courseName() + "低于及格线，可优先梳理薄弱知识点，并向任课教师咨询补习安排。")
                .toList();
        return new AcademicWarning(List.copyOf(risks), new CreditProgress(required, earned, percent),
                suggestions, required != null, semester, availableSemesters(student, semester), publishedCourseCount);
    }

    private List<PublishedCourse> publishedCourses(Accounts.User student, String throughSemester) {
        return jdbc.sql("""
                SELECT o.semester, c.course_id, c.course_name, c.credit, s.score
                FROM enrollments e
                JOIN scores s ON s.offering_id = e.offering_id AND s.student_account = e.student_account
                JOIN course_offerings o ON o.offering_id = e.offering_id
                JOIN courses c ON c.course_id = o.course_id
                WHERE e.student_account = :account AND s.status = 'published'
                  AND (:throughSemester IS NULL OR o.semester <= :throughSemester)
                """)
                .param("account", student.account())
                .param("throughSemester", throughSemester, Types.VARCHAR)
                .query((row, index) -> new PublishedCourse(
                        row.getString("semester"), row.getString("course_id"), row.getString("course_name"),
                        row.getBigDecimal("credit"), row.getBigDecimal("score")))
                .list();
    }

    private List<String> availableSemesters(Accounts.User student, String selected) {
        var semesters = new TreeSet<String>(Comparator.reverseOrder());
        semesters.addAll(jdbc.sql("""
                SELECT DISTINCT o.semester
                FROM enrollments e JOIN course_offerings o ON o.offering_id = e.offering_id
                WHERE e.student_account = :account
                """)
                .param("account", student.account()).query(String.class).list());
        semesters.add(student.currentSemester());
        semesters.add(selected);
        return List.copyOf(semesters);
    }

    private Detail detail(Accounts.User student, String courseId, List<StudentRecord> records) {
        var record = records.stream().filter(entry -> entry.item().courseId().equals(courseId))
                .max(Comparator.comparing(entry -> entry.item().semester()))
                .orElseThrow(() -> new Problem(404, "该学期未选修这门课程"));
        var item = record.item();
        if (item.score() == null) {
            return null;
        }

        var stats = student.className() == null || student.className().isBlank()
                ? new ClassStats(null, null, null, null, null)
                : classStats(record.offeringId(), student.className(), item.score());
        return new Detail(item.courseId(), item.courseName(), item.score(), item.grade(), item.gpaPoint(),
                item.credit(), stats.rank(), stats.total(), stats.publishedCount(),
                stats.average(), stats.maximum(), record.assessment());
    }

    private ClassStats classStats(String offeringId, String className, BigDecimal score) {
        return jdbc.sql("""
                SELECT COUNT(*) AS class_total, COUNT(s.score) AS class_published_count,
                       AVG(s.score) AS average_score, MAX(s.score) AS maximum_score,
                       1 + SUM(CASE WHEN s.score > :score THEN 1 ELSE 0 END) AS class_rank
                FROM enrollments e
                JOIN accounts a ON a.account = e.student_account
                LEFT JOIN scores s ON s.offering_id = e.offering_id AND s.student_account = e.student_account
                                  AND s.status = 'published'
                WHERE e.offering_id = :offeringId AND a.role = 'student' AND a.class_name = :className
                """)
                .param("offeringId", offeringId)
                .param("className", className)
                .param("score", score)
                .query((row, index) -> {
                    var average = row.getBigDecimal("average_score");
                    return new ClassStats(average == null ? null : row.getInt("class_rank"),
                            row.getInt("class_total"), row.getInt("class_published_count"),
                            average == null ? null : average.setScale(2, RoundingMode.HALF_UP),
                            row.getBigDecimal("maximum_score"));
                })
                .single();
    }

    private static void requireOwner(Accounts.User teacher, String teacherAccount) {
        if (!teacher.account().equals(teacherAccount)) {
            throw new Problem(403, "只能操作本人授课课程的成绩");
        }
    }

    private static final class WeightedAverage {
        private BigDecimal total = BigDecimal.ZERO;
        private BigDecimal credits = BigDecimal.ZERO;

        void include(BigDecimal value, BigDecimal credit) {
            total = total.add(value.multiply(credit));
            credits = credits.add(credit);
        }

        BigDecimal value() {
            return credits.signum() == 0 ? null : total.divide(credits, 2, RoundingMode.HALF_UP);
        }
    }

    private static String grade(BigDecimal score) {
        return switch (score.intValue() / 10) {
            case 10, 9 -> "优秀";
            case 8 -> "良好";
            case 7 -> "中等";
            case 6 -> "及格";
            default -> "不及格";
        };
    }

    private static BigDecimal gpaPoint(BigDecimal score) {
        if (score.intValue() < 60) {
            return BigDecimal.ZERO;
        }
        return score.movePointLeft(1).subtract(GPA_DEDUCTION).min(MAX_GPA).setScale(2, RoundingMode.HALF_UP);
    }

    private record Offering(String id, String teacherAccount) {}
    private record OwnedScore(String teacherAccount, SavedScore data) {}
    private record StudentRecord(String offeringId, String assessment, ScoreItem item, LocalDateTime publishedAt) {}
    private record StudentAverages(BigDecimal score, BigDecimal gpa) {}
    private record ClassStats(Integer rank, Integer total, Integer publishedCount,
                              BigDecimal average, BigDecimal maximum) {}

    private record WorkbenchRow(String courseId, String courseName, String className, int enrolled,
                                int pendingInput, int pendingPublish) {}
    record WorkbenchCourse(String courseId, String courseName, List<String> classes, int enrolledCount,
                           int pendingInputCount, int pendingPublishCount) {}
    record WorkbenchTodo(String type, String courseId, String courseName, String semester, int count,
                         int enrolledCount) {}
    record TeacherWorkbench(String semester, int courseCount, int classCount, int pendingInputCount,
                            int pendingPublishCount, List<WorkbenchTodo> todos, List<WorkbenchCourse> courses) {}

    record OfferingOption(String courseId, String courseName, String semester, BigDecimal credit,
                          List<StudentOption> students) {}
    record StudentOption(String studentId, String name, String scoreId, String status, BigDecimal score) {}
    record SavedScore(String scoreId, String courseId, String studentId, String studentName,
                      BigDecimal score, String status, String updatedAt, String semester) {}
    record ScoreItem(String courseId, String courseName, String teacherName, BigDecimal credit,
                     BigDecimal score, String grade, BigDecimal gpaPoint, String semester, String status) {}
    record Detail(String courseId, String courseName, BigDecimal score, String grade, BigDecimal gpaPoint,
                  BigDecimal credit, Integer classRank, Integer classTotal, Integer classPublishedCount,
                  BigDecimal classAvgScore, BigDecimal classMaxScore, String assessment) {}
    record StudentScores(String semester, BigDecimal weightedAvgScore, BigDecimal gpa, List<ScoreItem> list,
                         Detail detail) {}

    record LatestScore(String courseId, String courseName, BigDecimal score, String publishedAt,
                       String teacherName, BigDecimal credit, String grade) {}
    record OverviewReminder(int riskCount, BigDecimal creditPercent) {}
    record StudentOverview(String semester, int courseCount, int publishedCount, int pendingCount,
                           BigDecimal weightedAvgScore, BigDecimal gpa, List<LatestScore> latestScores,
                           OverviewReminder reminder) {}

    private record PublishedCourse(String semester, String courseId, String courseName,
                                   BigDecimal credit, BigDecimal score) {}
    record RiskCourse(String courseName, BigDecimal score, String riskLevel, String courseId) {}
    record CreditProgress(BigDecimal required, BigDecimal earned, BigDecimal percent) {}
    record AcademicWarning(List<RiskCourse> riskCourses, CreditProgress creditProgress, List<String> suggestions,
                           boolean dataComplete, String semester, List<String> availableSemesters,
                           int publishedCourseCount) {}

    private record ScoreBand(String label, int minimum) {}
    record SemesterGpa(String semester, BigDecimal gpa) {}
    record DistributionBucket(String range, int count) {}
    record Radar(List<String> indicators, List<BigDecimal> values) {}
    record ScoreStatistics(List<SemesterGpa> gpaTrend, List<DistributionBucket> distribution,
                           Radar radar, String currentSemester) {}

    static class Problem extends RuntimeException {
        private final int code;

        Problem(int code, String message) {
            super(message);
            this.code = code;
        }

        int code() {
            return code;
        }
    }
}
