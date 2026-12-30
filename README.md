# Adaptive Study Planner

A web app that turns your study tasks into a daily plan that adapts to your energy and focus.

## Features
- Add, edit, complete and delete study tasks
- Automatic study blocks for today and tomorrow
- Quick check-in that adjusts the plan
- Focus timer that logs study time
- Reminders when a study block starts

## How to run
1. Download the folder (index.html, styles.css, script.js).
2. Ensure all three files are in one folder.
3. Open index.html in Chrome, Edge or Firefox (Recommended Browsers).

## How to use
1. Add a task with a deadline, minutes and priority.
2. Check the study blocks.
3. Use the check-in to say how you feel.
4. Start the timer and log your session.

## How it works
- The app works using a loop of user action -> Change state -> Rebuild the plan -> Redraw the Page-> save and repeat loop.
- The tasks are organized and adapted using a score system where the task with highest score claims the slot:
  - Urgency – Overdue = 100, Due today = 80, Due tomorrow = 60, in 2 days = 45, within a week = 25, later = 8.
  - Priority – High = +30, Medium = +15, Low = 0.
  - Energy Match - +12 if the tasks best energy matches the slot. 
  - Variety – If the same task is done on the previous slot = -8 

## Project structure
- index.html: the page layout
- styles.css: the colours and layout
- script.js: the logic

## Limitations
- Plans only today and tomorrow
- Reminders only work while the page is open
- Data is saved in one browser in one device so changing browser or device will lose all plans and task

## Author
Rayna Nzomo (Raydom), Mount Kenya University, 30th December, 2026.
