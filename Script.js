( () => { //Function helping variables be priete
    'use strict'; //errors show instead of failing silently

    const STORAGE_KEY = 'adaptivestudentplanner.v1'; //Browser saving data
    const DEFAULT_BLOCKS = ['09:00', '11:00', '15:00']; //Sudy blocks
    const SKIP_PAST_SLOTS = true; //Slots used today are passed

    const $ = (id) => document.getElementById(id); //Shortcut
    const pad = (n) => String(n).padStart(2, '0'); //5 to 05

    const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; // toKey makes datefomat yyyy-mm-dd...... +1 to months coz jan=0

    const fromKey = (k) => { //Splits date to 'yyyy', 'mm', 'dd'.........map (number) gives each slip value a name
        const[y, m, d] = k.split('-').map(Number);
        return new Date(y, m - 1, d)
    };
    
    //Get a day by offset(Day changes by offset)
    const dayKey = (offset) => { //dayKey(0) = today, dayKey(1) = tomorrow
        const d = new Date()
        d.setHours(12, 0, 0, 0);
        d.setDate(d.getDate() + offset);
        return toKey(d); 
    };

    //Counting date btwn 2 dates
    const daysBetween = (aKey, bKey) => {
        const a = aKey.split('-').map(Number);
        const b = bKey.split('-').map(Number);
        return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) /86400000);
    }

    //Shiift from 24 to 12hr remain
    const fmtTime = (t) => {
        const [h, m] = t.split(':').map(Number);
        return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? 'PM' : 'AM'}`;
    };

    // to 21 dec
    const fmtDate = (k) => fromKey(k).toLocaleDateString(undefined, {day: 'numeric', month: 'short'});

    //eg 90 mins = 1hr 30 mins
    const fmtMinutes = (m) =>(m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min ` : `${m} min`);

    //initializing storage data
    const defaultState = () =>({
        tasks: [],
        plan: {},
        checkin: {energy: 'Steady energy', focus: 'A little distracted', blocks: [...DEFAULT_BLOCKS]},
        focusMinutes: 0,
        sessions: 0,
        remindersOn: false,
    });

    //loading values....try catch used for ensuring errors don't lead to crash
    function loadState(){
        try{
            const raw = localStorage.getItem(STORAGE_KEY);
            if(!raw) return defaultState();
            const saved = JSON.parse(raw);
            const base = defaultState();
            return {...base, ...saved, checkin: {...base.checkin, ...(saved.checkin || {}) }};
        }
        catch(e) {
            return defaultState();
        }
    }

    //saving (store as one piece of text)
    function saveState() {
        try{
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        }
        catch (e) {
            /* storage blocked - app still works */
        }
    }

    let state = loadState();  //app data stored when app loads
    let viewDay = 0;  //0 = today, 1 = tommorrow
    let lastChanges = [];  //Last change statements

    const getTask = (id) => state.tasks.find((t) => t.id === id);   //search for task with that id and stops at 1st match
    const remaining = (t) => Math.max(0, t.minutes - t.spent);  //min left for task
    const PRIORITY_RANK = {High: 0, Medium: 1, Low: 2 };

    const PRIORITY_STYLE = {
        High: ['#fde8e3', '#a13d2b'],
        Medium: ['#fff1d6', '#80642a'],
        Low: ['#e7f4ee', '#1f5e4e'],
    }

    let toastTimer = null;

    function toast(message){
        const el = $('toast');
        el.textContent = message;
        el.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove('show'), 4000);
    }

    //Show today's date in header
    function renderHeader() {
        $('today-date').textContent = new Date().toLocaleDateString(undefined, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
        });
    }

    function renderTask(){
        const list = $('task-list');
        list.innerHTML = '';    //empty list
        const today = dayKey(0);

        const sorted = [...state.tasks].sort((a, b) => {    //make a copy and sort it
            if(a.completed !== b.completed) return a.completed ? 1 : -1;
            return a.deadline.localeCompare(b.deadline) || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];  
        });

        const open = state.tasks.filter((t) => !t.completed).length; //keep matching tasks
        $('task-count').textContent = state.tasks.length ? `${open} open. ${state.tasks.length - open} done` : '';  //count goes to the label above the list
        $('task-empty').classList.toggle('hidden', state.tasks.length > 0);     //when list is empty shows text and disappers when a task is added

        const template = $('task-template');
        sorted.forEach((task) => {
            const row = template.content.firstElementChild.cloneNode(true);

            const overdue = !task.completed && task.deadline < today;   //Checks if task is overdue
            row.classList.toggle('overdue', overdue);
            row.classList.toggle('done', task.completed);
            
            //Show Scheduled Today/Tomorrow tag
            const sched = row.querySelector('.task-scheduled');
            const inToday = (state.plan[today] || []).some((b) => b.taskId === task.Id && !b.done);
            const inTomorrow = (state.plan[dayKey(1)] || []).some((b) => b.taskId === task.Id && !b.done);
            if (!task.completed && (inToday || inTomorrow)){
                sched.textContent = inToday ? 'Scheduled Today' : 'Scheduled Tomorrow';
                sched.classList.remove('hidden');
            }

            const check = row.querySelector('.task-check')
            check.checked = task.completed;
            check.addEventListener('change', () => toggleComplete(task.id, check.checked));   //WHwn box is checked mark as completed

            row.querySelector('.task-name').textContent = task.name;

            const pill = row.querySelector('.task-priority');
            pill.textContent = task.priority;
            [pill.style.background, pill.style.color] = PRIORITY_STYLE [task.priority] || PRIORITY_STYLE.Medium;
            
            row.querySelector('.task-overdue').classList.toggle('hidden', !overdue);

            row.querySelector('.task-meta').textContent =
                `${task.subject} . Due ${fmtDate(task.deadline)} . ${Math.min(task.spent, task.minutes)}/${task.minutes} min . ${task.energy}`;

            const pct = task.completed ? 100 : Math.min(100, Math.round((task.spent / task.minutes) * 100));
            row.querySelector('.task-progress-fill').style.width = `${pct}%`;       //progressbar width is persentage of estimated minutes already spent

            //EDIT TASK
            //prefill with t=task details
            row.querySelector('.edit-name').value = task.name;
            row.querySelector('.edit-subject').value = task.subject;
            row.querySelector('.edit-deadline').value = task.deadline;
            row.querySelector('.edit-duration').value = task.minutes;
            row.querySelector('.edit-priority').value = task.priority;
            row.querySelector('.edit-energy').value = task.energy;

            
            row.querySelector('.save-task').addEventListener('click', () => {
                const name = row.querySelector('.edit-name').value.trim();
                const subject = row.querySelector('.edit-subject').value.trim();
                const deadline = row.querySelector('.edit-deadline').value;
                const minutes = parseInt(row.querySelector('.edit-duration').value, 10);
                 if (!name || !subject || !deadline || !(minutes >= 5)){
                    toast('Please fill every Field (Minutes must be more than 5)');
                    return;
                }
                Object.assign(task, {       //copies new values onto existng tasks
                    name, subject, deadline, minutes,
                    priority: row.querySelector('.edit-priority').value,
                    energy: row.querySelector('.edit-energy').value,
                });
                buildPlan('fill', true);
                renderAll();
                toast('Task Updated.')
            });
                //delete task
            row.querySelector('.delete-task').addEventListener( 'click' , () => {
                if(!confirm(`Delete "${task.name}"?`)) return;
                state.tasks = state.tasks.filter((t) => t.id !== task.id); //keeps every task except this one
                buildPlan('fill', true);
                renderAll();
                toast('Task Deleted.');
            });
            list.appendChild(row);
        });
    }

    //find a task and mark it done/not done.....unticking a completed task opens as undone(0 minutes spent)
    function toggleComplete(id, checked){
        const t = getTask(id);
        if(!t) return;
        t.completed = checked;
        if(!checked && t.spent >= t.minutes) t.spent = 0;
        buildPlan('fill', true);
        renderAll();
        toast(checked ? 'Nice Work, Task Completed!' : 'Task Reopened!');
    }

    //Decision helpers
    function blockLength(){     //length of block
        const f = state.checkin.focus;
        if(f === 'Hard to focus') return 50;
        if(f ==='A little distracted') return 60;
        return 90;
    }

    function slotEnergy(time){
        const h = Number(time.split(':')[0]);
        if(h < 20) return 'High energy';
        if(h < 17) return 'Steady energy';
        return 'Low energy';
    }

    function slotsFor(offset){  // times for a day
        let slots = [...new Set(state.checkin.blocks)].sort();
        if(offset === 0 && SKIP_PAST_SLOTS){
            const now = new Date();
            const nowMin = now.getHours() * 60 + now.getMinutes();
            slots = slots.filter((t) => {
                const [h, m] = t.split(':').map(Number);
                return h * 60 + m + 30 > nowMin;
            });
        }
        return slots;
    }

    function score(task, forDay, targetEnergy, prevTaskId){
        const d = daysBetween(forDay, task.deadline);
        const urgency = d < 0 ? 100 : d === 0 ? 80 : d === 1 ? 60 : d === 2 ? 45 : d <= 7 ? 25 : 8;
        const priority = task.priority ==='High' ? 30 : task.priority == 'Medium' ? 15 : 0;
        const energy = task.energy === targetEnergy ? 12 : 0;
        const variety = task.id === prevTaskId ? -8 : 0;
        return urgency + priority + energy + variety;
    }

    function whyText(task, forDay, targetEnergy, continuing){   //explaination under blocks
        const d = daysBetween(forDay, task.deadline);
        const parts = [];
        if (d < 0) parts.push('Overdue');
        else if (d === 0) parts.push('Due Today');
        else if (d === 1) parts.push('Due Tomorrow');
        else if (d <= 7) parts.push(`Due in ${d} Days`);
        if (task.priority === 'High') parts.push('High Priority');
        if (task.energy === targetEnergy) parts.push('Suits your energy');
        if (continuing) parts.push('Continues Earlier Work');
        return parts.length ? parts.join(' . ') : 'Fits an open Slot';
    }
    function flatten(plan){ //turns the whole plan into one flat lookup
        const map = new Map();
        Object.entries(plan).forEach(([key, blocks]) =>
            blocks.forEach((b) => map.set(`${key} | ${b.time} | ${b.taskId}`, {key, block: b })));
        return map;
    }

    function buildPlan(mode, showChanges) {
        const keys = [dayKey(0), dayKey(1)];
        const before = flatten(state.plan);
        const next = {};
        const scheduled = {};

        keys.forEach((key, offset) => {
            const slots = slotsFor(offset);
            const kept = (state.plan[key] || []) .filter((b) => {
                const t = getTask(b.taskId);
                if (!t) return false;
                if (b.done) return true;
                if (t.completed || mode === 'rebuild') return false;
                return slots.includes(b.time);
            });
            kept.forEach((b) =>{
                if (!b.done) scheduled[b.taskId] = (scheduled[b.taskId] || 0) + b.minutes;
            });
            next[key] = kept;
        });

        const len = blockLength();
        let prev = null;

        keys.forEach((key, offset) =>{
            const taken = new Set(next[key].map((b) => b.time));

            slotsFor(offset).filter((t) => !taken.has(t)).forEach((time) => {
                const target = offset === 0 ? state.checkin.energy : slotEnergy(time);
                let best = null;
                let bestScore = -Infinity;

                state.tasks.forEach((t) => {
                    if (t.completed) return;
                    if (remaining(t) - (scheduled[t.id] || 0) <= 0) return;
                    if (t.deadline >= dayKey(0) && t.deadline < key) return;
                    const s = score(t, key, target, prev);
                    if(s > bestScore) {best = t; bestScore = s;}
                });

                if(!best) return;

                const left = remaining(best) - (scheduled[best.id] || 0);
                const minutes = Math.min(len, left);
                next[key].push({
                    id: newId(),
                    time,
                    taskId: best.id,
                    name: best.name,
                    minutes,
                    done: false,
                    why: whyText(best, key, target, best.spent > 0 || (scheduled[best.id] || 0) > 0),
                    urgent: daysBetween(key, best.deadline) <= 1,
                });
                scheduled[best.id] = (scheduled[best.id] || 0) + minutes;
                prev = best.id;
            });
            next[key].sort((a, b) => a.time.localeCompare(b.time));
        });

        state.plan = next;

        if(showChanges){
            const after = flatten(next);
            const label = (k, b) => `${k === keys[0] ? 'Today' : 'Tomorrow'} ${fmtTime(b.time)} - ${(getTask(b.taskId) || b) .name}`;
            const lines = [];
            after.forEach((v, id) => {
                if (!before.has(id)) lines.push({ type: 'added', text: `Added: ${label(v.key, v.block)}` });
            });
            before.forEach((v, id) => {
                if (!after.has(id) && !v.block.done) lines.push({ type: 'removed', text: `Removed: ${label(v.key, v.block)}` });
            });
            lastChanges = lines;
        }
        saveState();
    }

    //Creating block list
    function renderSchedule(){
        document.querySelectorAll('.plan-tab').forEach(tab =>
            tab.classList.toggle('is-active', Number(tab.dataset.day) === viewDay));
        
        const list = $('schedule-list');
        list.innerHTML = '';
        const blocks = state.plan[dayKey(viewDay)] || [];
        const empty = $('schedule-empty');
        empty.classList.toggle('hidden', blocks.length > 0);
        if(!blocks.length){
            empty.textContent = !state.tasks.length
            ? 'Add a task'
            : `Nothing Scheduled for ${viewDay === 0 ? 'today' : 'tomorrow'}`
        }

        blocks.forEach((b) =>{
            const task = getTask(b.taskId);
            if (!task) return;

            const item = document.createElement('div');
            item.className = 'schedule-item' + (b.urgent && !b.done ? ' urgent' : '') + (b.done ? ' done' : '');

            const top = document.createElement('div');
            top.className = 'schedule-top';

            const time = document.createElement('span');
            time.className = 'schedule-time';
            time.textContent = `${fmtTime(b.time)} . ${b.minutes} min`;

            const flag = document.createElement('span');
            flag.className = 'schedule-flag' + (b.urgent && !b.done ? ' urgent' : '');
            flag.textContent = b.done ? 'Done' : b.urgent ? 'urgent' : task.priority;
            top.append(time, flag);


            const name = document.createElement('p');
            name.className = 'schedule-task';
            name.textContent = task.name;
            const subj = document.createElement('span');
            subj.textContent = ` s. ${task.subject}`;
            name.appendChild(subj);

            const why = document.createElement('p');
            why.className = 'schedule-why';
            why.textContent = b.why;

            item.append(top, name, why);

            if (!b.done) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'schedule-done-btn';
                btn.dataset.blockId = b.id;
                btn.textContent = 'Mark Block as Done';
                item.appendChild(btn);
            }
            list.appendChild(item);
        });
    }

    //Show changes made
    function renderPlanChanges(){
        const box = $('plan-changes');
        const ul = $('plan-changes-list');
        ul.innerHTML = '';
        box.classList.toggle('hidden', lastChanges.length === 0);

        lastChanges.slice(0, 6).forEach((c) =>{
            const li = document.createElement('li');
            li.className = c.type;
            li.textContent = c.text;
            ul.appendChild(li);
        });

        if (lastChanges.length > 6){
            const li = document.createElement('li');
            li.textContent = `...and ${lastChanges.length - 6} more change${lastChanges.length - 6 === 1 ? '' : 's'}`;
            ul.appendChild(li);
        }
    }

    //counts blocks and how many are done and percentage
    function todayStats() {
        const blocks = state.plan[dayKey(0)] || [];
        const done = blocks.filter((b) => b.done).length;
        return { total: blocks.length, done, pct: blocks.length ? Math.round((done / blocks.length) * 100) : 0 };
    }

    //looks thru today and tomorrow for blocks that ain't done
    function nextBlock() {
        for (const key of [dayKey(0), dayKey(1)]) {
            const b  = (state.plan[key] || []).find((x) => !x.done);
            if (b) return {key, block: b };
        }
        return null;
    }


    function renderSummary() {
        const {total, done, pct} = todayStats();
        $('progress-ring').style.setProperty('--progress', `${pct}%`);
        $('progress-number').textContent = `${pct}%`;
        $('header-progress').style.width = `${pct}%`;

        let desc;
        if (!state.tasks.length) desc = 'No task planned yet.';
        else if (!total) desc = 'No blocks left for today.';
        else desc = `${done} of ${total} block${total === 1 ? '' : 's'} done today.`;
        $('progress-description').textContent = desc;
        $('header-progress-label').textContent = total ? `${done} of ${total} blocks done` : 'Nothing planned for today';

        const open = state.tasks.filter((t) => !t.completed);
        const next = nextBlock();
        let rec;
        if (!state.tasks.length){
            rec = 'Add your first task and the plan will build itself';
        }
        else if(!open.length){
            rec = 'You are all caught up. Rest well or add Something else';
        }
        else if(next){
            const t = getTask(next.block.taskId);
            const when = next.key === dayKey[0] ? 'today' : 'tomorrow';
            rec = `Work on ${t.name} ${t.subject} for ${next.block.minutes} min ${when} ${fmtTime(next.block.time)}. ${next.block.why}.`;
        }
        else{
            const t = [...open].sort((a, b) => a.deadline.localeCompare(b.deadline))[0];
            rec = `Start with "${t.name}", due ${fmtDate(t.deadline)}. No slots are free so try the focus timer.`;
        }
        $('recommendation-text').textContent = rec;

        $('focus-total').textContent = fmtMinutes(state.focusMinutes);
        $('accuracy-note').textContent = state.sessions
            ? `${state.sessions} focus session${state.sessions === 1 ? '' : 's'} logged. keep the rhythm going.`
            : 'Every focused minute builds momentum.';
    }

    function renderWeek() {
        const list = $('week-list');
        list.innerHTML = '';
        const rows = [];

        for (let i = 0; i < 7; i++) {
            const key = dayKey(i);
            let minutes, text, planned;
            if (1 < 2) {
                minutes = (state.plan[key] || []).filter((b) => !b.done).reduce((s, b) => s + b.minutes, 0);
                text = `${minutes}  mins planned`;
                planned = false;
            }
            else{
                minutes = state.plan.filter((t) => !t.completed && t.deadline === key).reduce((s, b) => s + remaining(t), 0);
                text = `${minutes}  mins due`;
                planned = true;
            }
            const label = i === 0 ? 'Today' : i === 1 ? 'tomorrow' : fromKey(key).toLocaleDateString(undefined, {weekend: 'short', day: 'numeric'});
            rows.push({ label, minutes, text, planned});
        }

        const max = Math.max(120, ...rows.map((r) => r.minutes));
        rows.forEach ((r) => {
            const wrap = document.createElement('div');
            const top = document.createElement('div');
            top.className = 'week-top-row';
            const a = document.createElement('span'); a.textContent = r.label;
            const b = document.createElement('span'); b.textContent = r.text;
            top.append(a, b);

            const track = document.createElement('div');
            track.className = 'week-track';
            const bar = document.createElement('div');
            bar.className = 'week-bar' + (r.planned ? ' Planned' : '');
            bar.style.width = `${Math.round((r.minutes / max) * 100)}%`;
            track.appendChild(bar);

            wrap.append(top, track);
            list.appendChild(wrap);
        });
    }

    //working on dropdown filled with to be done tasks
    function renderTimeTargets() {
        const select = $('timer-target');
        const current = select.value;
        select.innerHTML = '';

        const open = state.tasks.filter((t) => !t.completed);
        if(!open.length){
            const o = document.createElement('options');
            o.textContent = 'Add first Task';
            o.value = '';
            select.appendChild(o);
            return;
        }
        open.forEach((t) => {
            const o = document.createElement('option');
            o.value = t.id;
            o.textContent = `${t.name} (${t.subject})`;
            select.appendChild(o);
        });
        if (open.some((t) => t.id === current)) select.value = current; 
    }

    //Red banner at the top for overdue tasks
    function renderOverdue() {
        let banner = $('overdue-banner');
        const overdue = state.tasks.filter((t) => !t.completed && t.deadline < dayKey[0]);
        if (!overdue.length){if (banner) banner.remove(); return;}

        if(!banner) {
            banner = document.createElement('div');
            banner.id = 'overdue-banner';
            banner.className = 'overdue-banner';
            banner.setAttribute ('role', 'alert');
            const dash = $('dashboard');
            dash.insertBefore(banner, dash.firstChild);
        }
        const names = overdue.slice(0, 3).map((t) => `"${t.name}"`).join(', ');
        const more = overdue.length > 3 ? `and ${overdue.lenght - 3} more` : '';
        banner.textContent = `${overdue.length} overdue task${overdue.length === 1 ? '' : 's'}: ${names}${more}. They get first pick of your slots. Finish them or move to next deadine.`;
    }

    //redraws everything
    function renderAll(){
        renderOverdue();
        renderHeader();
        renderSummary();
        renderTask();
        renderSchedule();
        renderPlanChanges();
        renderWeek();
        renderTimeTargets();
    }

    const timer = {
        total: blockLength() * 60,
        remaining: blockLength() * 60,
        running: false,
        endAt: 0,
        handle: null,
    };

    //display as MM:SS
    function renderTimer() {
        const m = Math.floor(timer.remaining / 60);
        const s = timer.remaining % 60;
        $('timer-display').textContent = `${pad(m)}:${pad(s)}`;
    }

    //Cancels repeating job (handle)
    function stopTimer() {
        clearInterval(timer.handle);
        timer.handle = null;
        timer.running = false;
    }

    //hanges timer length after a check in
    function syncTimerLength() {
        if (timer.running || timer.remaining !== timer.total) return;
        timer.total = blockLength() * 60;
        timer.remaining = timer.total;
        renderTimer();
    }

    //works secs left from real clock
    function tick() {
        timer.remaining = Math.max(0, Math.round((timer.endAt - Date.now()) /1000));
        renderTimer();
        if (timer.remaining === 0){
            stopTimer();
            logSession(Math.round(timerTotal / 60));
        }
    }

    //logs minutes spent on task, marks complete if done,resets timer,rebuils plan and redraws
    function logSession(minutes) {
        const t = getTask($('timer-target').value);
        if (!t) {toast('Choose task to log this session aganist.'); return; }

        t.spent += minutes;
        state.focusMinutes += minutes;
        state.sessions += 1;

        let msg = `Logged ${minutes} mins on "${t.name}".`;
        if(t.spent >= t.minutes && !t.completed) { t.completed = true; msg += ' Task Completed!'; }

        timer.total = blockLength() * 60;
        timer.remaining = timer.total
        renderTimer();
        buildPlan('fill', true);
        renderAll();
        toast(msg);
    }
    
    //set finish time and starts tick every 500 milliseconds
    $('timer-start').addEventListener('click', () =>{
        if (timer.running) return;
        if (!$('timer-target').value) {toast('Add a first task, then pick it here'); return; }
        if (timer.remaining === 0) timer.remaining = timer.total;
        timer.endAt = Date.now() + timer.remaining * 1000;
        timer.running = true;
        timer.handle = setInterval(tick, 500);
    });

    //updates timer once and stops and continues after clicking start
    $('timer-pause').addEventListener('click', () =>{
        if(!timer.running) return;
        tick();
        stopTimer();
    });

    //stops and sets full length
    $('timer-reset').addEventListener('click', () =>{
        stopTimer();
        timer.total = blockLength() * 60;
        timer.remaining = timer.total;
        renderTimer();
    });

    //logs session
    $('timer-complete').addEventListener('click', () =>{
        if(timer.running) tick();
        stopTimer();
        const minutes = Math.round ((timer.total - timer.remaining) / 60);
        if (minutes < 1) {toast('Run the timer for more than a minute'); return;}
        logSession(minutes);
    });

    //checkin
    $('reflection-form').addEventListener('submit', (e) =>{
        console.log('checkin clicked');
        e.preventDefault();
        state.checkin = {
            energy: $('reflection-energy').value,
            focus: $('reflection-focus').value,
            blocks: $('available-blocks').value.split(','),
        };
        buildPlan('fill', true);
        syncTimerLength();
        renderAll();
        toast(`Check-in saved. Your plan has adapted (timer is now ${Math.round(timer.total / 60)} min).`);
    });



    //dropdowms saved to the saved choices
    function restoreCheckin(){
        $('reflection-energy').value = state.checkin.energy;
        $('reflection-focus').value = state.checkin.focus;
        $('available-blocks').value = state.checkin.blocks.join(',');
    }
    
    //Reminder
    function renderReminderButton() {
        const btn = $('reminder-btn');
        const note = $('reminder-note');

        if(!('Notification' in window)) {
            btn.disabled = true;
            note.textContent = 'This Browser Does not support notifications';
            return;
        }
        if(Notification.permission === 'denied'){
            btn.disabled = true;
            note.textContent = 'Notifications are blocked. Allow them on Browser Settings';
            return;
        }
        btn.textContent = state.remindersOn ? 'Turn Reminders Off' : 'Turn Reminders On';
        note.textContent = state.remindersOn ? 'Reminders are on while this page is open' : '';
    }

    async function toggleReminders() {
        if(state.remindersOn) {
            state.remindersOn = false;
            saveState();
            renderReminderButton();
            toast('Permissions turned off')
            return;
        }
        
        const result = await Notification.requestPermission();
        if (result !== 'granted') {
            renderReminderButton();
            toast('Permissions Are not given, so reminders stay off');
            return;
        }

        state.remindersOn = true;
        saveState();
        renderReminderButton();
        new Notification ('Reminders are on', { body: 'you will get a popup when a block starts.'});
    }

    //Checks today's task that ain't done/notified and marks the ones notified
    function checkReminders(){
        if (!state.remindersOn) return;
        if (!('Notification' in window) || Notification.permission !== 'granted') return;

        const now = new Date();
        const nowMin = now.getHours() * 60 + now.getMinutes();
        let changed = false;

        (state.plan.dayKey(0) || []).forEach((b) => {
            if (b.done || b.notified) return;
            const [h, m] = b.time.split(':').map(Number);
            const start = h * 60 + m;

            //10 mins window room for notifiying
            if (nowMin >= start && nowMin < start + 10) {
                const t = getTask(b.taskId);
                new Notification  ('Block Starting', {body: `${t ? t.name : b.name} . ${b.minutes} min`,});
                b.notified = true;  //Marks the block notified to avoid other notifs
                changed = true;
            }
        });

        if(changed) saveState();
    }

    $('reminder-btn').addEventListener('click', toggleReminders);
    setInterval(checkReminders, 30000)  //runs check every 30 secs

    //day switch on tabs rebuild blocks
    document.querySelectorAll('.plan-tab').forEach((tab) =>
        tab.addEventListener('click', () =>{
            viewDay = Number(tab.dataset.day);
            renderSchedule();
        }));
    
    //marking block as done
    $('schedule-list').addEventListener('click', (e) =>{
        const btn = e.target.closest('.schedule-done-btn');
        if (!btn) return;

        for (const key of Object.keys(state.plan)) {
            const b = state.plan[key].find((x) => x.id === btn.dataset.blockId);
            if (!b) continue;
            b.done = true;
            const t = getTask(b.taskId);
            if(t) {
                t.spent += b.minutes;
                if (t.spent >= t.minutes) t.completed  = true;
            }
            break;
        }
        buildPlan('fill', true);
        renderAll();
        toast('Block Marked as Done');
    });

    //Rebuilding plan
    $('replan').addEventListener('click', () => {
        buildPlan('rebuild', true);
        renderAll();
        toast(lastChanges.length ? 'Plan Rebuilt' : 'Plan Rebuilt. Nothing Needed to Change');
    })

    //Unique id for each task
    const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(32).slice(2));

    //don't allow past deadlines
    $('deadline').min = dayKey(0);

    //form handler
    $('task-form').addEventListener('submit', (e) => {  //when subited run function
        e.preventDefault();

        const task = {
            id: newId(),
            name:$('task-name').value.trim(),
            subject: $('subject').value.trim(),
            deadline: $('deadline').value,
            minutes: parseInt($('duration').value, 10),
            priority: $('priority').value,
            energy: $('energy').value,
            spent: 0,
            completed: false,
        };

        if (!task.name || !task.subject || !task.deadline || !(task.minutes >= 5)){
            toast('Please fill every Field (Minutes must be more than 5)');
            return;
        }

        state.tasks.push(task);
        buildPlan('fill', true);
        renderAll();
        e.target.reset(); //clear form after saving
        toast('Task Added');
    })
    
    restoreCheckin();
    renderTimer();
    renderReminderButton();
    buildPlan('fill', false);
    renderAll();
    checkReminders();
})();
