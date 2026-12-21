( () => { //Function helping variables be priete
    'use strict'; //errors show instead of failing silently

    const STORAGE_KEY = 'adaptivestudentplanner.v1'; //Browser saving data
    const DEFAULT_BLOCKS = ['9:00', '11:00', '15:00']; //Sudy blocks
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
    const dayBetween = (aKey, bKey) => {
        const a = aKey.split('-').map(Number);
        const b = bKey.split('-').map(Number);
        return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) /8640000);
    }

    //Shiift from 24 to 12hr
    const fmtTime = (t) => {
        const [h, m] = t.split(':').map(Number);
        return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? 'PM' : 'AM'}`;
    };

    // to 21 dec
    const fmtDate = (k) => fromKey(k).toLocalDateString(undefined, {day: 'numeric', month: 'short'});

    //eg 90 mins = 1hr 30 mins
    const fmtMinutes = (m) =>(m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min ` : `${m}min`);

    console.log(dayKey(0), dayKey(1), dayBetween(dayKey(0), dayKey(3)), fmtTime(`15:30`), fmtMinutes(90));
})();