package com.project.taskflowback.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class EmployeeEmailService {

    private final JavaMailSender mailSender;

    @Value("${spring.mail.username}")
    private String senderEmail;

    public EmployeeEmailService(JavaMailSender mailSender) {
        this.mailSender = mailSender;
    }

    public void sendTemporaryPassword(
            String employeeName,
            String employeeEmail,
            String username,
            String temporaryPassword
    ) {

        SimpleMailMessage message = new SimpleMailMessage();

        message.setFrom(senderEmail);
        message.setTo(employeeEmail);
        message.setSubject("Welcome to TaskFlow - Your Account Credentials");

        message.setText(
                "Hello " + employeeName + ",\n\n" +

                        "Your TaskFlow employee account has been created successfully.\n\n" +

                        "Here are your login credentials:\n\n" +

                        "Username: " + username + "\n" +
                        "Temporary Password: " + temporaryPassword + "\n\n" +

                        "For security reasons, you must change your temporary password " +
                        "when you log in for the first time.\n\n" +

                        "Please do not share these credentials with anyone.\n\n" +

                        "Regards,\n" +
                        "TaskFlow Administration Team"
        );

        mailSender.send(message);
    }
}
