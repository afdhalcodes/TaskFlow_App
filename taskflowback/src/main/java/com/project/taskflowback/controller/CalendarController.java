package com.project.taskflowback.controller;

import com.project.taskflowback.dto.calendar.CalendarDeadlineResponse;
import com.project.taskflowback.model.NodeType;
import com.project.taskflowback.service.CalendarService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/calendar")
public class CalendarController {

    private final CalendarService calendarService;

    public CalendarController(CalendarService calendarService) {
        this.calendarService = calendarService;
    }

    @GetMapping("/deadlines")
    public ResponseEntity<List<CalendarDeadlineResponse>> getDeadlines(
            @RequestParam(required = false) NodeType type,
            @RequestParam(required = false) Long clientId,
            @RequestParam(required = false) Long ownerProfileId,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "false") boolean overdueOnly,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                calendarService.getDeadlines(
                        type,
                        clientId,
                        ownerProfileId,
                        status,
                        overdueOnly,
                        startDate,
                        endDate,
                        authentication
                )
        );
    }
}