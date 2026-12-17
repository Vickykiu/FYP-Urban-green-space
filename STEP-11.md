# Step 11 Usability and acceptance testing

This step prepares the user evaluation for the Web-Based GIS Urban Green Space Accessibility Planning Support System. Invite representative public users and administrators to try the working system, observe whether they can complete the proposed tasks, and record their feedback. Step 10 checks functional requirements; Step 11 checks whether people can use those functions clearly and confidently.

## Current status

The evaluation procedure and recording sheets are ready. No participant sessions or acceptance results have been recorded. Run the sessions only after Steps 1-4 are complete and the application contains approved CSV data. Use the real prototype-aligned interface, and do not present synthetic test-fixture data as Petaling park data.

## Participants and session setup

Recruit representative people for the two intended roles:

- Public users who may search for nearby green spaces or explore accessibility information.
- Administrators who may upload and validate CSV files, manage records or generate reports.

Record role and broad device type only. Do not collect names, email addresses, passwords, exact home locations or other unnecessary personal data. Participation should be voluntary. Explain that the session evaluates the system, not the participant, and ask before recording audio, video or identifiable screen content.

Test at least one desktop-sized and one phone-sized layout. If tablets are in scope for your acceptance criteria, include a tablet session too. Use the same approved test data and task wording across comparable sessions. Do not let the administrator participant import a real production dataset during the observation; use a copy intended for testing and follow the normal CSV upload/validation/confirmation workflow.

## Moderator introduction

Read this before each session:

> Thank you for taking part. I am testing the green-space planning system, not you. Please try the tasks as you normally would and say what you expect to happen. I may ask what you are looking for, but I will not guide you unless you become stuck. You may stop at any time. Please do not enter private personal information. I will record task outcomes and comments without your name.

Ask the participant to think aloud. Start a timer when each task begins. If help is needed, record the task as **Completed with help** and note what assistance was given; do not quietly count it as an independent completion.

## Public-user tasks

Use the same locally approved test dataset for all public tasks.

| Task | Ask the participant to… | Successful outcome |
|---|---|---|
| P1 | Find a named green space on the map and open its details. | Finds the correct record and identifies its name and category. |
| P2 | Choose a location inside Petaling and find green spaces within 1 km. | Selects a valid location and can interpret the returned distance results. |
| P3 | Run accessibility analysis for the selected location. | Completes the analysis and understands the displayed distance/coverage result. |
| P4 | Open the planning dashboard, choose an area or category, and apply the filter. | Applies the selection and can explain which results changed. |
| P5 | Open the Reports page and view a published report. | Finds and opens the report, then returns to the report list. |
| P6 | Recover from a provided unavailable-data or invalid-location state. | Understands the message and identifies the offered next action. |

## Administrator tasks

Use a dedicated disposable test account with only the permissions required for the session.

| Task | Ask the participant to… | Successful outcome |
|---|---|---|
| A1 | Sign in and find the green-space data management/upload function. | Reaches the correct administrator function after authentication. |
| A2 | Upload the provided valid test CSV and inspect validation results. | Understands the validation summary and does not import before review. |
| A3 | Try the provided CSV containing an invalid row. | Finds the row-level issue and understands why import is blocked. |
| A4 | Confirm import of the valid test dataset. | Completes the explicit confirmation and sees a clear completion state. |
| A5 | Find, edit and save a designated test green-space record. | Locates the record, changes only the requested field and sees the saved value. |
| A6 | Configure a planning report, save a draft, then generate a report. | Understands the difference between private draft and published generated report. |

If a task cannot be performed because a page, permission or real dataset is unavailable, record **Blocked by setup** rather than treating it as a user failure.

## Per-task observation record

Copy one row for each task and participant into the evaluation notes.

| Participant code | Role | Device | Task ID | Outcome (independent / helped / failed / setup-blocked) | Time (seconds) | Hesitation or error observed | Participant comment |
|---|---|---|---|---|---:|---|---|
|  |  |  |  |  |  |  |  |

Do not coach the participant during the task unless they ask or are unable to proceed. Note the exact point where they hesitated and the label or control involved.

## Post-session feedback form

Ask the participant to rate each statement from **1 Strongly disagree** to **5 Strongly agree**. Include **N/A** if the participant did not try that area.

| Statement | Rating (1-5 or N/A) |
|---|---:|
| I could find the function I needed. |  |
| The page labels and instructions were clear. |  |
| The map and results were easy to understand. |  |
| The system told me clearly when something went wrong. |  |
| I could tell what to do next after an error. |  |
| The pages and controls were easy to use on this device. |  |
| I would feel confident using this system again. |  |

Open-ended questions:

1. Which task was easiest? What helped?
2. Which task was hardest? What made it difficult?
3. Was any wording, icon or result unclear?
4. What is the one change that would help you most?
5. Is there anything else you would like to add?

## Acceptance review

Use this practical review alongside the proposal requirements and Step 10 traceability matrix:

| Acceptance area | Review question | Record |
|---|---|---|
| Task completion | Can each role complete the tasks that apply to them? Which tasks require help or fail? | Independent, helped, failed and setup-blocked counts by task. |
| Clarity | Can participants explain the page labels, distance results, dashboard figures and report status in their own words? | Confusions, misunderstandings and positive observations. |
| Error recovery | Do participants understand what happened and how to retry, correct input or return? | Error state and recovery outcome. |
| Device use | Can participants use the interface at the tested desktop, tablet or phone size? | Device size, overflow, control visibility and task outcome. |
| Requirement acceptance | Does the observed task demonstrate its linked FR from Step 10? | Link each observation to FR1-FR11 and note pass, issue or not applicable. |

The proposal specifies clear navigation, responsive pages, error guidance, administrator authentication, data reliability and three-second performance targets. Preserve those as acceptance checks. Performance must be measured separately with representative data as described in Step 10. Do not claim it passes from a usability session alone.

The proposal does not specify numeric usability cutoffs. Before the formal evaluation, agree with your supervisor on the minimum task-completion and feedback criteria, participant mix and sample size. Record that decision in the results before interpreting scores; do not invent a pass threshold after seeing participant responses.

## Issue log and retest

| Issue ID | Task / page | What happened | Severity (blocks / slows / cosmetic) | Proposed change | Owner | Status | Retest evidence |
|---|---|---|---|---|---|---|---|
|  |  |  |  |  |  |  |  |

Fix issues that block a required task before acceptance. Retest the affected task after a change and add the new outcome to the log. Keep the original observation so the improvement can be demonstrated.

## Final acceptance summary

Complete this after all sessions and any required retests.

```text
Evaluation dates:
Public participants / roles / device types:
Administrator participants / device types:
Approved test dataset used:
Tasks attempted:
Independent completions:
Completions with help:
Failures:
Blocked by setup:
Most important usability findings:
Issues fixed and retested:
Issues remaining and reason:
Supervisor acceptance criteria agreed on (date):
Acceptance decision and reviewer:
Evidence folder / screenshot names:
```

Step 11 is complete only when sessions have been run, observations and feedback have been recorded, required issues have been retested, and the supervisor-agreed acceptance criteria have been reviewed.

