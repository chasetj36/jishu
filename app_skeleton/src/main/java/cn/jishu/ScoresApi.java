package cn.jishu;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import java.io.IOException;
import java.math.BigDecimal;
import java.util.regex.Pattern;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class ScoresApi {
    private static final Pattern SEMESTER = Pattern.compile("[0-9]{4}-(0[1-9]|1[0-2])");
    private static final BigDecimal MAX_SCORE = BigDecimal.valueOf(100);

    private final Scores scores;
    private final Sessions sessions;

    ScoresApi(Scores scores, Sessions sessions) {
        this.scores = scores;
        this.sessions = sessions;
    }

    @GetMapping("/api/teacher/workbench")
    ResponseEntity<AuthApi.Reply> workbench(
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam(name = "semester", required = false) String semester) {
        var teacher = requireUser(authorization, "teacher");
        return reply(200, "success", scores.workbench(teacher, semester(semester, teacher, false)));
    }

    @GetMapping("/api/teacher/score-entry/options")
    ResponseEntity<AuthApi.Reply> options(
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        var teacher = requireUser(authorization, "teacher");
        return reply(200, "success", scores.entryOptions(teacher));
    }

    @PostMapping("/api/scores")
    ResponseEntity<AuthApi.Reply> save(
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestBody SaveScore input) {
        var teacher = requireUser(authorization, "teacher");
        String courseId = requiredId(input.courseId(), 24, "请选择课程");
        String studentId = requiredId(input.studentId(), 32, "请选择学生");
        String semester = semester(input.semester(), teacher, false);
        BigDecimal score = input.score();
        if (score == null || score.signum() < 0 || score.compareTo(MAX_SCORE) > 0 || score.scale() > 2) {
            throw new Scores.Problem(400, "成绩须为 0 到 100 的数字，最多保留两位小数");
        }
        String remark = input.remark() == null ? "" : input.remark().strip();
        if (remark.codePointCount(0, remark.length()) > 120) {
            throw new Scores.Problem(400, "备注最多 120 字");
        }

        return reply(200, "成绩保存成功", scores.save(teacher, courseId, semester, studentId, score, remark));
    }

    @PostMapping("/api/scores/{scoreId}/publish")
    ResponseEntity<AuthApi.Reply> publish(
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable("scoreId") String scoreId) {
        var teacher = requireUser(authorization, "teacher");
        scoreId = requiredId(scoreId, 36, "成绩记录编号无效");
        return reply(200, "成绩发布成功", scores.publish(teacher, scoreId));
    }

    @GetMapping("/api/scores")
    ResponseEntity<AuthApi.Reply> list(
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam(name = "semester", required = false) String semester,
            @RequestParam(name = "courseId", required = false) String courseId,
            @RequestParam(name = "sort", required = false) String sort,
            @RequestParam(name = "order", required = false) String order,
            @RequestParam(name = "studentId", required = false) String studentId) {
        var student = requireUser(authorization, "student");
        if (studentId != null && !student.account().equals(studentId)) {
            throw new Scores.Problem(403, "只能查询本人的成绩");
        }
        String selectedSemester = semester(semester, student, true);
        String selectedCourse = courseId == null ? null : requiredId(courseId, 24, "课程编号无效");
        String sortField = sort == null ? "score" : sort;
        String sortOrder = order == null ? "desc" : order;
        if (!("score".equals(sortField) || "credit".equals(sortField))
                || !("asc".equals(sortOrder) || "desc".equals(sortOrder))) {
            throw new Scores.Problem(400, "排序参数无效");
        }

        return reply(200, "success",
                scores.forStudent(student, selectedSemester, selectedCourse, sortField, sortOrder.equals("desc")));
    }

    @GetMapping("/api/student/overview")
    ResponseEntity<AuthApi.Reply> overview(
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam(name = "semester", required = false) String semester) {
        var student = requireUser(authorization, "student");
        return reply(200, "success", scores.overview(student, semester(semester, student, false)));
    }

    @GetMapping("/api/scores/statistics")
    ResponseEntity<AuthApi.Reply> statistics(
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam(name = "dimension", defaultValue = "semester") String dimension) {
        var student = requireUser(authorization, "student");
        if (!"semester".equals(dimension)) {
            throw new Scores.Problem(400, "当前仅支持按学期统计");
        }
        return reply(200, "success", scores.statistics(student));
    }

    @GetMapping("/api/warning")
    ResponseEntity<AuthApi.Reply> warning(
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam(name = "semester", required = false) String semester) {
        var student = requireUser(authorization, "student");
        return reply(200, "success", scores.warning(student, semester(semester, student, false)));
    }

    private Accounts.User requireUser(String authorization, String role) {
        String token = authorization != null && authorization.regionMatches(true, 0, "Bearer ", 0, 7)
                ? authorization.substring(7) : null;
        var user = sessions.find(token)
                .orElseThrow(() -> new Scores.Problem(401, "登录状态已失效，请重新登录"));
        if (!role.equals(user.role())) {
            throw new Scores.Problem(403, "当前身份无权执行此操作");
        }
        return user;
    }

    private static String semester(String value, Accounts.User user, boolean allowAll) {
        String selected = value == null ? user.currentSemester() : value;
        if (!(allowAll && "all".equals(selected)) && !SEMESTER.matcher(selected).matches()) {
            throw new Scores.Problem(400, "学期格式无效，请使用 YYYY-MM");
        }
        return selected;
    }

    private static String requiredId(String value, int maxLength, String message) {
        String id = value == null ? "" : value.strip();
        if (id.isEmpty() || id.length() > maxLength) {
            throw new Scores.Problem(400, message);
        }
        return id;
    }

    @ExceptionHandler(Scores.Problem.class)
    ResponseEntity<AuthApi.Reply> knownError(Scores.Problem problem) {
        return reply(problem.code(), problem.getMessage(), null);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<AuthApi.Reply> invalidJson() {
        return reply(400, "请提交有效的录分数据，成绩必须使用数字", null);
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<AuthApi.Reply> serverError(Exception exception) {
        LoggerFactory.getLogger(ScoresApi.class).error(
                "Score request failed ({})", exception.getClass().getSimpleName());
        return reply(500, "服务暂时不可用，请稍后重试", null);
    }

    private static ResponseEntity<AuthApi.Reply> reply(int code, String message, Object data) {
        return ResponseEntity.status(code).header(HttpHeaders.CACHE_CONTROL, "no-store")
                .body(new AuthApi.Reply(code, message, data));
    }

    record SaveScore(String courseId, String studentId, String semester,
                     @JsonDeserialize(using = ScoreNumber.class) BigDecimal score, String remark) {}

    static class ScoreNumber extends JsonDeserializer<BigDecimal> {
        @Override
        public BigDecimal deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            if (!parser.currentToken().isNumeric()) {
                return (BigDecimal) context.handleUnexpectedToken(BigDecimal.class, parser);
            }
            return parser.getDecimalValue();
        }
    }
}
