package cn.jishu;

import java.time.Duration;
import java.util.regex.Pattern;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import jakarta.servlet.http.HttpServletRequest;

@RestController
class AuthApi {
    private static final Pattern ACCOUNT_FORMAT = Pattern.compile("[A-Za-z0-9]{1,32}");
    private final Accounts accounts;
    private final Sessions sessions;

    AuthApi(Accounts accounts, Sessions sessions) {
        this.accounts = accounts;
        this.sessions = sessions;
    }

    @PostMapping("/api/login")
    ResponseEntity<Reply> login(@RequestBody Login input,
                                @CookieValue(name = Sessions.COOKIE, required = false) String previousToken,
                                HttpServletRequest request) {
        String account = input.account() == null ? "" : input.account().strip();
        String password = input.password();
        if (!ACCOUNT_FORMAT.matcher(account).matches() || password == null || password.isBlank()
                || password.length() > 128
                || !("student".equals(input.role()) || "teacher".equals(input.role()))) {
            return reply(400, "请填写有效的账号、密码和登录身份");
        }

        var record = accounts.find(account).orElse(null);
        if (record == null || !record.accepts(password)) {
            return reply(401, "账号或密码不正确");
        }
        var user = record.user();
        if (!user.role().equals(input.role())) {
            return reply(401, "所选身份与账号不匹配");
        }

        String token = sessions.create(user);
        sessions.revoke(previousToken);
        var data = new LoginData(token, user.userId(), user.name(), user.role(),
                user.avatar(), user.className(), user.currentSemester());
        return response(200)
                .header(HttpHeaders.SET_COOKIE, cookie(token, Sessions.LIFETIME, request))
                .body(new Reply(200, "登录成功", data));
    }

    @PostMapping("/api/logout")
    ResponseEntity<Reply> logout(
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @CookieValue(name = Sessions.COOKIE, required = false) String pageToken,
            HttpServletRequest request) {
        String token = authorization != null && authorization.regionMatches(true, 0, "Bearer ", 0, 7)
                ? authorization.substring(7) : null;
        boolean revoked = sessions.revoke(token);
        int code = revoked ? 200 : 401;
        var response = response(code);
        if (pageToken != null && (pageToken.equals(token) || sessions.find(pageToken).isEmpty())) {
            response.header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO, request));
        }
        return response.body(new Reply(code, revoked ? "已退出登录" : "登录状态已失效，请重新登录", null));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<Reply> invalidJson() {
        return reply(400, "请提交有效的登录数据");
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<Reply> serverError(Exception exception) {
        LoggerFactory.getLogger(AuthApi.class).error(
                "Authentication request failed ({})", exception.getClass().getSimpleName());
        return reply(500, "服务暂时不可用，请稍后重试");
    }

    private static String cookie(String token, Duration lifetime, HttpServletRequest request) {
        return ResponseCookie.from(Sessions.COOKIE, token)
                .httpOnly(true).secure(request.isSecure()).sameSite("Strict")
                .path("/").maxAge(lifetime).build().toString();
    }

    private static ResponseEntity.BodyBuilder response(int code) {
        return ResponseEntity.status(code).header(HttpHeaders.CACHE_CONTROL, "no-store");
    }

    private static ResponseEntity<Reply> reply(int code, String message) {
        return response(code).body(new Reply(code, message, null));
    }

    record Login(String account, String password, String role, Boolean remember) {}
    record Reply(int code, String message, Object data) {}
    record LoginData(String token, String userId, String name, String role, String avatar,
                     String className, String currentSemester) {}
}
