package cn.jishu;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.springframework.web.util.HtmlUtils.htmlEscape;

import java.io.IOException;
import java.net.URI;
import java.util.Objects;
import java.util.function.Function;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class Pages {
    private final Sessions sessions;
    private final String login;
    private final String dashboard;
    private final String studentHome;
    private final String scoreEntry;
    private final String grades;
    private final String statistics;
    private final String warning;
    private final String rest;
    private final String studentMe;
    private final String breakout;
    private final String bubbles;

    Pages(Sessions sessions) throws IOException {
        this.sessions = sessions;
        login = readPage("login");
        dashboard = readPage("dashboard");
        String studentNav = readPage("student-nav");
        studentHome = readStudentPage("student-dashboard", studentNav, "/student");
        scoreEntry = readPage("grade-entry");
        grades = readStudentPage("grades", studentNav, "/student/scores");
        statistics = readPage("statistics");
        warning = readPage("warning");
        rest = readStudentPage("rest", studentNav, "/student/rest");
        studentMe = readStudentPage("student-me", studentNav, "/student/me");
        breakout = readPage("breakout");
        bubbles = readPage("bubbles");
    }

    @GetMapping({"/", "/login"})
    ResponseEntity<String> login(@CookieValue(name = Sessions.COOKIE, required = false) String token) {
        return sessions.find(token)
                .map(user -> redirect("/" + user.role()))
                .orElseGet(() -> html(login));
    }

    @GetMapping("/student")
    ResponseEntity<String> student(@CookieValue(name = Sessions.COOKIE, required = false) String token) {
        return rolePage(token, "student", this::studentDashboard);
    }

    @GetMapping("/teacher")
    ResponseEntity<String> teacher(@CookieValue(name = Sessions.COOKIE, required = false) String token) {
        return rolePage(token, "teacher", this::dashboard);
    }

    @GetMapping("/student/scores")
    ResponseEntity<String> studentScores(@CookieValue(name = Sessions.COOKIE, required = false) String token) {
        return rolePage(token, "student", user -> grades);
    }

    @GetMapping("/student/statistics")
    ResponseEntity<String> studentStatistics(@CookieValue(name = Sessions.COOKIE, required = false) String token) {
        return rolePage(token, "student", user -> statistics);
    }

    @GetMapping("/student/warning")
    ResponseEntity<String> studentWarning(@CookieValue(name = Sessions.COOKIE, required = false) String token) {
        return rolePage(token, "student", user -> warning);
    }

    @GetMapping("/student/rest")
    ResponseEntity<String> studyRest(@CookieValue(name = Sessions.COOKIE, required = false) String token) {
        return rolePage(token, "student", user -> rest);
    }

    @GetMapping("/student/me")
    ResponseEntity<String> studentMe(@CookieValue(name = Sessions.COOKIE, required = false) String token) {
        return rolePage(token, "student", this::studentProfile);
    }

    @GetMapping("/student/rest/breakout")
    ResponseEntity<String> breakout(@CookieValue(name = Sessions.COOKIE, required = false) String token) {
        return rolePage(token, "student", user -> breakout);
    }

    @GetMapping("/student/rest/bubbles")
    ResponseEntity<String> bubbles(@CookieValue(name = Sessions.COOKIE, required = false) String token) {
        return rolePage(token, "student", user -> bubbles);
    }

    @GetMapping("/teacher/score-entry")
    ResponseEntity<String> teacherScoreEntry(@CookieValue(name = Sessions.COOKIE, required = false) String token) {
        return rolePage(token, "teacher", user -> scoreEntry);
    }

    private ResponseEntity<String> rolePage(String token, String role, Function<Accounts.User, String> render) {
        var user = sessions.find(token).orElse(null);
        if (user == null) {
            return redirect("/login?reason=required");
        }
        if (!user.role().equals(role)) {
            return redirect("/" + user.role() + "?reason=forbidden");
        }
        return html(render.apply(user));
    }

    private String studentDashboard(Accounts.User user) {
        return studentHome.formatted(htmlEscape(user.name()),
                htmlEscape(Objects.toString(user.className(), "学生")),
                htmlEscape(user.currentSemester()));
    }

    private String studentProfile(Accounts.User user) {
        String className = user.className();
        return studentMe.formatted(htmlEscape(user.name()),
                htmlEscape(className == null || className.isBlank() ? "未登记" : className),
                htmlEscape(user.account()));
    }

    private String dashboard(Accounts.User user) {
        return dashboard.formatted(htmlEscape(user.name()), htmlEscape(user.currentSemester()));
    }

    private static String readStudentPage(String name, String nav, String currentPath) throws IOException {
        String currentLink = "href=\"" + currentPath + "\"";
        String activeNav = nav.replace(currentLink, currentLink + " aria-current=\"page\"");
        return readPage(name).replace("<!-- student-nav -->", activeNav.stripTrailing());
    }

    private static String readPage(String name) throws IOException {
        return new ClassPathResource("pages/" + name + ".html").getContentAsString(UTF_8);
    }

    private static ResponseEntity<String> html(String content) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .contentType(new MediaType("text", "html", UTF_8)).body(content);
    }

    private static ResponseEntity<String> redirect(String location) {
        return ResponseEntity.status(302).cacheControl(CacheControl.noStore())
                .location(URI.create(location)).build();
    }
}
