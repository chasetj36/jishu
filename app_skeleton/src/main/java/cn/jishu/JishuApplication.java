package cn.jishu;

import java.sql.Connection;
import javax.sql.DataSource;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class JishuApplication {
    public static void main(String[] args) {
        SpringApplication.run(JishuApplication.class, args);
    }

    @Bean
    ApplicationRunner verifyDatabase(DataSource dataSource) {
        return args -> {
            try (Connection connection = dataSource.getConnection();
                 var accounts = connection.prepareStatement("SELECT 1 FROM accounts LIMIT 1");
                 var scores = connection.prepareStatement("SELECT 1 FROM scores LIMIT 1");
                 var accountRows = accounts.executeQuery();
                 var scoreRows = scores.executeQuery()) {
                var database = connection.getMetaData();
                LoggerFactory.getLogger(JishuApplication.class).info(
                        "{} {} 连接成功，accounts 表可读取（{}），scores 表可读取（{}）",
                        database.getDatabaseProductName(), database.getDatabaseProductVersion(),
                        accountRows.next() ? "存在账号" : "空表", scoreRows.next() ? "存在成绩" : "空表");
            }
        };
    }
}
