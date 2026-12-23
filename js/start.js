/*
 * /start/ — book a first (beginners) class.
 *
 * Step 1 lists the upcoming beginner sessions for the next DAYS_AHEAD days,
 * built from /data/schedule.json (the same sheet-backed file as /schedule/).
 * A class counts as a beginner class when its title contains "beginner" or
 * "fundamental" (and is not a kids class). Its location is Wack Wack when the
 * title ends in "- Wack Wack", otherwise Makati — same rule as
 * scripts/build_schedule.py.
 *
 * Step 2 collects name / phone / email and POSTs to /api/register
 * (functions/api/register.js), which appends a row to the sign-up sheet.
 */
(function () {
  "use strict";

  var TZ = "Asia/Manila";
  var DAYS_AHEAD = 14;
  var MIN_LEAD_MIN = 60; // hide sessions starting in less than an hour
  var DOW = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  var LOCS = {
    makati: { label: "Makati", sub: "Salcedo Village", href: "/contact/" },
    wackwack: { label: "Wack Wack", sub: "Mandaluyong", href: "/locations/wack-wack/" },
  };
  var LOC_SUFFIX = /\s*[-–—]?\s*wack\s*wack\s*$/i;

  var listEl = document.getElementById("class-list");
  var filterEl = document.getElementById("loc-filter");
  var form = document.getElementById("step-details");
  var chosenEl = document.getElementById("chosen");
  var errEl = document.getElementById("form-error");
  var doneEl = document.getElementById("step-done");
  var classStep = document.getElementById("step-class");
  var messageEl = document.getElementById("booking-message");
  var copyBtn = document.getElementById("copy-booking");
  var copyStatus = document.getElementById("copy-status");
  function selectBookingMessage() {
    messageEl.focus();
    messageEl.select();
    messageEl.setSelectionRange(0, messageEl.value.length);
  }
  function copyBookingMessage() {
    if (!messageEl || !messageEl.value) return;
    function fallback() {
      selectBookingMessage();
      try {
        if (document.execCommand("copy")) {
          copyStatus.textContent = "Copied. Open Messenger and paste the details into your chat.";
          return;
        }
      } catch (_) {}
      copyStatus.textContent = "Select and copy the details manually, then open Messenger.";
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(messageEl.value).then(function () {
        copyStatus.textContent = "Copied. Open Messenger and paste the details into your chat.";
      }, fallback);
    } else { fallback(); }
  }
  if (copyBtn && messageEl && copyStatus) copyBtn.addEventListener("click", copyBookingMessage);

  var sessions = [];
  var filter = "all";
  var programme = "all";
  var programmeEl = document.createElement("label");
  programmeEl.className = "block mb-6";
  programmeEl.innerHTML = '<span class="block text-warm-gray text-sm font-semibold mb-2">Programme</span><select id="programme-filter" class="w-full bg-surface border border-warm-light px-4 py-3 text-warm-dark" aria-label="Programme"></select>';
  filterEl.insertAdjacentElement("afterend", programmeEl);
  var programmeSelect = programmeEl.querySelector("select");
  var selected = null;

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function toMin(hhmm) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm).trim());
    return m ? +m[1] * 60 + +m[2] : null;
  }

  // Today's date in Manila as a UTC-midnight Date, plus minutes since midnight.
  function manilaToday() {
    var p = {};
    new Intl.DateTimeFormat("en-US", {
      timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false,
    }).formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return {
      date: new Date(Date.UTC(+p.year, +p.month - 1, +p.day)),
      minutes: (+p.hour % 24) * 60 + +p.minute,
    };
  }

  function isoDate(d) { return d.toISOString().slice(0, 10); }

  function niceDate(d) {
    return d.toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
  }

  function classProgramme(c) {
    var t = c.title || "", note = c.note || "";
    // Appointment windows and competition sessions are not bookable first classes.
    if (/appointment|1-on-1|private/i.test(note) || /competition|open mat/i.test(t)) return "";
    if (/kids?|junior|youth/i.test(t) && c.type === "bjj") return "Kids BJJ";
    if (c.type === "bjj" && /beginner|fund[ai]ment/i.test(t)) return "BJJ Beginners";
    if (c.type === "judo") return "Judo";
    if (c.type === "karate") return "Karate / Fighting System";
    if (c.type === "taekwondo") return "Taekwondo";
    if (c.type === "yoga") return "Yoga & Mobility";
    return "";
  }
  function isBeginner(c) { return !!classProgramme(c); }

  function buildSessions(data) {
    var coaches = (data.meta && data.meta.coaches) || {};
    var today = manilaToday();
    var out = [];
    (data.classes || []).filter(isBeginner).forEach(function (c) {
      var start = toMin(c.start);
      if (start == null || !(c.day in DOW)) return;
      var loc = LOC_SUFFIX.test(c.title) ? "wackwack" : "makati";
      var title = c.title.replace(LOC_SUFFIX, "").replace(/\s+/g, " ").trim();
      var coach = (c.coaches || []).map(function (s) { return coaches[s] ? coaches[s].name : s; }).join(" & ");
      for (var i = 0; i < DAYS_AHEAD; i++) {
        var d = new Date(today.date.getTime() + i * 864e5);
        if (d.getUTCDay() !== DOW[c.day]) continue;
        if (i === 0 && start - today.minutes < MIN_LEAD_MIN) continue;
        out.push({
          date: isoDate(d), dateLabel: niceDate(d), day: c.day, start: c.start, end: c.end,
          title: title, rawTitle: c.title, location: loc, coach: coach, programme: classProgramme(c),
          sort: d.getTime() + start * 6e4,
        });
      }
    });
    return out.sort(function (a, b) { return a.sort - b.sort; });
  }

  function renderFilter() {
    var present = {};
    sessions.forEach(function (s) { present[s.location] = true; });
    var keys = Object.keys(LOCS).filter(function (k) { return present[k]; });
    if (keys.length < 2) { filterEl.innerHTML = ""; return; }
    var opts = [["all", "All locations"]].concat(keys.map(function (k) { return [k, LOCS[k].label]; }));
    filterEl.innerHTML = opts.map(function (o) {
      var on = o[0] === filter;
      return '<button type="button" role="tab" aria-selected="' + on + '" data-f="' + o[0] + '" class="px-5 py-2 border font-display font-bold uppercase tracking-[0.08em] text-xs transition-colors ' +
        (on ? "border-terracotta bg-terracotta text-cream" : "border-warm-light text-warm-gray hover:text-warm-dark") + '">' + esc(o[1]) + "</button>";
    }).join("");
  }

  function renderProgrammes() {
    var available = sessions.filter(function(s) { return filter === "all" || s.location === filter; });
    var keys = [...new Set(available.map(function(s) { return s.programme; }))].sort();
    if (programme !== "all" && keys.indexOf(programme) < 0) programme = "all";
    programmeSelect.innerHTML = '<option value="all">All programmes</option>' + keys.map(function(key) { return '<option value="' + esc(key) + '">' + esc(key) + '</option>'; }).join("");
    programmeSelect.value = programme;
  }
  programmeSelect.addEventListener("change", function() {
    programme = programmeSelect.value; selected = null; form.classList.add("hidden"); renderList();
  });
  function renderList() {
    renderProgrammes();
    var shown = sessions.filter(function (s) { return (filter === "all" || s.location === filter) && (programme === "all" || s.programme === programme); });
    if (!shown.length) {
      listEl.innerHTML = '<p class="text-warm-gray">No available introductory classes in the next two weeks. Please <a href="/contact/" class="text-accent">contact us</a> and we\'ll find a time for you.</p>';
      return;
    }
    var html = "", lastDate = null;
    shown.forEach(function (s) {
      var idx = sessions.indexOf(s);
      if (s.date !== lastDate) {
        html += '<p class="text-warm-gray-light font-display font-bold uppercase tracking-[0.15em] text-xs pt-4 first:pt-0">' + esc(s.dateLabel) + "</p>";
        lastDate = s.date;
      }
      var on = selected === s;
      html += '<button type="button" data-i="' + idx + '" aria-pressed="' + on + '" class="w-full text-left flex items-center justify-between gap-4 p-4 sm:p-5 border-2 transition-colors ' +
        (on ? "border-terracotta bg-terracotta/10" : "border-warm-light bg-surface hover:border-warm-gray-light") + '">' +
        '<span><span class="block font-display font-bold text-warm-dark">' + esc(s.title) + "</span>" +
        '<span class="block text-warm-gray text-sm mt-1">' + esc(LOCS[s.location].label) + " &middot; " + esc(LOCS[s.location].sub) +
        (s.coach ? " &middot; Coach " + esc(s.coach) : "") + "</span></span>" +
        '<span class="text-accent font-display font-semibold tabular-nums whitespace-nowrap">' + esc(s.start) + " – " + esc(s.end) + "</span></button>";
    });
    listEl.innerHTML = html;
  }

  function choose(s) {
    selected = s;
    renderList();
    chosenEl.innerHTML =
      '<div><p class="font-display font-bold text-warm-dark">' + esc(s.title) + "</p>" +
      '<p class="text-warm-gray text-sm mt-1">' + esc(s.dateLabel) + " &middot; " + esc(s.start) + "–" + esc(s.end) +
      " &middot; " + esc(LOCS[s.location].label) + (s.coach ? " &middot; Coach " + esc(s.coach) : "") + "</p></div>" +
      '<button type="button" id="change" class="text-accent hover:text-terracotta-light text-sm whitespace-nowrap">Change</button>';
    form.classList.remove("hidden");
    form.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(function () { form.elements.name.focus({ preventScroll: true }); }, 400);
  }

  filterEl.addEventListener("click", function (e) {
    var b = e.target.closest("[data-f]");
    if (!b) return;
    filter = b.dataset.f;
    renderFilter();
    renderList();
  });

  listEl.addEventListener("click", function (e) {
    var b = e.target.closest("[data-i]");
    if (b) choose(sessions[+b.dataset.i]);
  });

  chosenEl.addEventListener("click", function (e) {
    if (e.target.id === "change") classStep.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  function showError(msg) {
    errEl.textContent = msg;
    errEl.classList.toggle("hidden", !msg);
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!selected) return showError("Please choose a class first.");
    var f = form.elements;
    var name = f.name.value.trim(), phone = f.phone.value.trim(), email = f.email.value.trim();
    if (name.length < 2) return showError("Please enter your name.");
    if ((phone.match(/\d/g) || []).length < 7) return showError("Please enter a valid mobile number.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showError("Please enter a valid email address.");
    showError("");

    var booking = selected;
    var btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = "Booking…";
    fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: booking.date, day: booking.day, start: booking.start, end: booking.end,
        title: booking.rawTitle, name: name, phone: phone, email: email, website: f.website.value,
      }),
    })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        if (!res.ok || !res.j.ok) throw new Error(res.j.error || "Something went wrong.");
        classStep.classList.add("hidden");
        form.classList.add("hidden");
        document.getElementById("done-text").innerHTML =
          esc(name.split(" ")[0]) + ", you're registered for <strong class=\"text-warm-dark\">" + esc(booking.title) +
          "</strong> on " + esc(booking.dateLabel) + ", " + esc(booking.start) + "–" + esc(booking.end) +
          " at KMA " + esc(LOCS[booking.location].label) + ".";
        var dl = document.getElementById("done-loc");
        dl.href = LOCS[booking.location].href;
        if (messageEl) {
          messageEl.value = [
            "Hello KMA! I have booked a class online.",
            "Name: " + name,
            "Mobile: " + phone,
            "Email: " + email,
            "Programme: " + booking.title,
            "Location: KMA " + LOCS[booking.location].label,
            "Date: " + booking.dateLabel + " (" + booking.date + ")",
            "Time: " + booking.start + "–" + booking.end + " (Manila time)",
          ].join("\n");
          if (copyStatus) copyStatus.textContent = "";
        }
        doneEl.classList.remove("hidden");
        doneEl.scrollIntoView({ behavior: "smooth", block: "center" });
        doneEl.focus({ preventScroll: true });
      })
      .catch(function (err) {
        showError(err.message + " Please try again, or text us at 0917 824 2420.");
        btn.disabled = false;
        btn.textContent = "Book my class";
      });
  });

  fetch("/data/schedule.json")
    .then(function (r) { return r.json(); })
    .then(function (data) {
      sessions = buildSessions(data);
      var want = location.hash.slice(1);
      if (LOCS[want]) filter = want;
      renderFilter();
      renderList();
    })
    .catch(function () {
      listEl.innerHTML = '<p class="text-warm-gray">Could not load the schedule. Please <a href="/contact/" class="text-accent">contact us</a> to book a class.</p>';
    });
})();

