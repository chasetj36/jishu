package cn.jishu;

import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.Optional;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class Accounts {
    private final JdbcClient jdbc;

    Accounts(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    Optional<Account> find(String account) {
        return jdbc.sql("""
                SELECT account, user_id, display_name, password_hash, role, class_name, current_semester
                FROM accounts WHERE account = :account
                """)
                .param("account", account)
                .query((row, index) -> new Account(
                        new User(row.getString("account"), row.getString("user_id"),
                                row.getString("display_name"), row.getString("role"),
                                row.getString("class_name"), row.getString("current_semester")),
                        row.getString("password_hash")))
                .optional();
    }

    record User(String account, String userId, String name, String role, String className, String currentSemester) {
        String avatar() {
            return "/assets/avatar-" + role + ".png";
        }
    }

    record Account(User user, String passwordHash) {
        boolean accepts(String password) {
            String[] parts = passwordHash.split(":", 2);
            var decoder = Base64.getDecoder();
            byte[] salt = decoder.decode(parts[0]);
            byte[] expected = decoder.decode(parts[1]);
            var keySpec = new PBEKeySpec(password.toCharArray(), salt, 600_000, 256);
            try {
                byte[] actual = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
                        .generateSecret(keySpec).getEncoded();
                return MessageDigest.isEqual(expected, actual);
            } catch (GeneralSecurityException exception) {
                throw new IllegalStateException("Password verification unavailable", exception);
            } finally {
                keySpec.clearPassword();
            }
        }
    }
}
