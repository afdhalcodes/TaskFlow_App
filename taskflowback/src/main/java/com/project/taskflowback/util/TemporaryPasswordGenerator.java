package com.project.taskflowback.util;

import org.springframework.stereotype.Component;

import java.security.SecureRandom;

@Component
public class TemporaryPasswordGenerator {

    private static final int PASSWORD_LENGTH = 16;

    private static final String UPPERCASE =
            "ABCDEFGHJKLMNPQRSTUVWXYZ";

    private static final String LOWERCASE =
            "abcdefghijkmnopqrstuvwxyz";

    private static final String NUMBERS =
            "23456789";

    private static final String SPECIAL_CHARACTERS =
            "@#$%&*!?";

    private static final String ALL_CHARACTERS =
            UPPERCASE + LOWERCASE + NUMBERS + SPECIAL_CHARACTERS;

    private final SecureRandom secureRandom = new SecureRandom();

    public String generatePassword() {

        char[] password = new char[PASSWORD_LENGTH];

        // Guarantee at least one character from each category
        password[0] = randomCharacter(UPPERCASE);
        password[1] = randomCharacter(LOWERCASE);
        password[2] = randomCharacter(NUMBERS);
        password[3] = randomCharacter(SPECIAL_CHARACTERS);

        // Fill the remaining positions
        for (int i = 4; i < PASSWORD_LENGTH; i++) {
            password[i] = randomCharacter(ALL_CHARACTERS);
        }

        // Shuffle the password characters
        for (int i = password.length - 1; i > 0; i--) {

            int randomIndex = secureRandom.nextInt(i + 1);

            char temp = password[i];
            password[i] = password[randomIndex];
            password[randomIndex] = temp;
        }

        return new String(password);
    }

    private char randomCharacter(String characters) {

        int index = secureRandom.nextInt(characters.length());

        return characters.charAt(index);
    }
}
