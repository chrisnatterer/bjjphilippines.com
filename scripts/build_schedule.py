#!/usr/bin/env python3
"""Regenerate the /schedule/ timetable from data/schedule.json.

The schedule page used to be hand-coded HTML with every class positioned by
exact pixel math — impossible for a non-technical person to edit safely. This
script makes the schedule *data-driven* (the same pattern as build_roster.py):
edit data/schedule.json, run this, and the desktop grid, legend, and mobile
day-list are regenerated — once per location (Makati / Wack Wack, see LOCATIONS)
and discipline tab (Grappling / Striking, see GROUPS) — between the
SCHEDULE:PANELS markers in schedule/index.html. It also rebuilds the class list
on each location page (LOCATION_PAGES, SCHEDULE:LIST markers) and the homepage
week table (HOME:SCHEDULE markers, Makati only).

    python3 scripts/build_schedule.py

Later: a Google Sheet -> schedule.json sync will feed this so coaches can edit
the timetable in a spreadsheet (see build_roster.py for the sheet-read pattern).
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "schedule.json"
PAGE = ROOT / "schedule" / "index.html"
HOME = ROOT / "index.html"  # homepage "On the mat this week" block

DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
DAY_FULL = {
    "Mon": "Monday", "Tue": "Tuesday", "Wed": "Wednesday", "Thu": "Thursday",
    "Fri": "Friday", "Sat": "Saturday", "Sun": "Sunday",
}
HOUR_PX = 100  # one hour is 100px; keep short classes and coaches readable

# The page shows one tab per discipline group so the timetable isn't cluttered.
# Each class type (see TYPES in sync_schedule.py) belongs to one group; a type
# not listed here falls into the first group. Add new types here when adding
# them to the sheet's Type dropdown.
GROUPS = [
    {"key": "grappling", "types": {"bjj", "judo"}},
    {"key": "striking", "types": {"striking", "karate", "selfdefence", "taekwondo"}},
    {"key": "wellness", "types": {"yoga"}},
]


def group_of(type_key: str) -> str:
    for g in GROUPS:
        if type_key in g["types"]:
            return g["key"]
    return GROUPS[0]["key"]


# Locations. The sheet has no Location column: a class belongs to Wack Wack when
# its title ends in "- Wack Wack" (that suffix is stripped for display). Everything
# else is Makati. The first location is the default on /schedule/.
LOCATIONS = [
    {"key": "makati", "match": None},
    {"key": "wackwack", "match": "wack wack"},
]
LOC_SUFFIX = re.compile(r"\s*[-–—]?\s*wack\s*wack\s*$", re.I)


def location_of(c: dict) -> str:
    if c.get("location"):
        return c["location"]
    title = c["title"].lower()
    for loc in LOCATIONS:
        if loc["match"] and loc["match"] in title:
            return loc["key"]
    return LOCATIONS[0]["key"]


def prepare(classes: list[dict]) -> list[dict]:
    """Tag each class with its location and clean its title for display."""
    out = []
    for c in classes:
        c = dict(c)
        c["location"] = location_of(c)
        c["title"] = " ".join(LOC_SUFFIX.sub("", c["title"]).split())
        out.append(c)
    return out

# Abbreviations used only in narrow (side-by-side) desktop blocks where the full
# title won't fit. Full title is still shown everywhere there's room, and on mobile.
ABBREV = {
    "Muay Thai / Boxing": "MT / Boxing",
}


def mins(t: str) -> int:
    h, m = t.split(":")
    return int(h) * 60 + int(m)


# ---------------------------------------------------------------------------
# Calendar layout: split overlapping classes into side-by-side columns.
# Non-overlapping classes stay full width; only a cluster of classes that
# actually overlap in time gets divided into columns.
# ---------------------------------------------------------------------------
def layout_day(classes: list[dict]) -> list[dict]:
    evs = sorted(classes, key=lambda c: (mins(c["start"]), mins(c["end"])))
    clusters: list[list[dict]] = []
    cur: list[dict] = []
    cur_end = 0
    for c in evs:
        if cur and mins(c["start"]) < cur_end:
            cur.append(c)
            cur_end = max(cur_end, mins(c["end"]))
        else:
            if cur:
                clusters.append(cur)
            cur = [c]
            cur_end = mins(c["end"])
    if cur:
        clusters.append(cur)

    placed: list[dict] = []
    for cluster in clusters:
        lane_ends: list[int] = []
        for c in cluster:
            s, e = mins(c["start"]), mins(c["end"])
            lane = None
            for i, end in enumerate(lane_ends):
                if end <= s:
                    lane, lane_ends[i] = i, e
                    break
            if lane is None:
                lane = len(lane_ends)
                lane_ends.append(e)
            c["_col"] = lane
        for c in cluster:
            c["_ncols"] = len(lane_ends)
            placed.append(c)
    return placed


# ---------------------------------------------------------------------------
# Desktop grid
# ---------------------------------------------------------------------------
def coach_row_desktop(coaches, meta) -> str:
    parts = []
    for i, slug in enumerate(coaches):
        c = meta["coaches"][slug]
        if i > 0:
            parts.append('<span class="text-warm-gray">&</span>')
        if c.get("img"):
            parts.append(f'<img src="{c["img"]}" alt="" class="w-4 h-4 rounded-full object-cover">')
        parts.append(f'<span class="text-warm-dark font-medium">{esc(c["short"])}</span>')
    return f'<div class="flex items-center gap-1.5 mt-1">{"".join(parts)}</div>'


def desktop_block(c, meta, start_h) -> str:
    t = meta["types"][c["type"]]
    top = (mins(c["start"]) - start_h * 60) * HOUR_PX / 60
    height = (mins(c["end"]) - mins(c["start"])) * HOUR_PX / 60
    ncols = c.get("_ncols", 1)
    col = c.get("_col", 0)

    if ncols == 1:
        pos_cls = "left-1 right-1 "
        geo = f"top: {top:g}px; height: {height:g}px;"
    else:
        w = 100.0 / ncols
        pos_cls = ""
        geo = (f"top: {top:g}px; height: {height:g}px; "
               f"left: calc({col * w:.2f}% + 2px); width: calc({w:.2f}% - 4px);")

    coaches = c.get("coaches", [])
    is_link = len(coaches) == 1 and meta["coaches"][coaches[0]].get("profile", True)
    hover = f' {t["hover"]} transition-colors' if is_link else ""
    cls = f'absolute {pos_cls}{t["bg"]} border {t["border"]} rounded p-2 text-xs{hover} overflow-hidden'

    # Narrow (split) blocks use a short title if one is available; full-width
    # blocks always show the full title.
    if ncols > 1:
        title = c.get("shortTitle") or ABBREV.get(c["title"]) or c["title"]
    else:
        title = c["title"]
    time_line = f'{c["start"]}–{c["end"]}'
    # Prefix the note (e.g. "1-on-1") only on full-width blocks; narrow split
    # columns don't have room, and the mobile view still carries the note.
    if c.get("note") and not coaches and ncols == 1:
        time_line = f'{c["note"]} &middot; {time_line}'

    third = coach_row_desktop(coaches, meta) if coaches else ""
    inner = (f'<p class="font-display font-bold text-warm-dark">{title}</p>'
             f'<p class="text-warm-gray">{time_line}</p>{third}')

    if is_link:
        return f'<a href="/coaches/{coaches[0]}/" class="{cls}" style="{geo}">{inner}</a>'
    return f'<div class="{cls}" style="{geo}">{inner}</div>'


def build_grid(data, classes) -> str:
    meta = data["meta"]
    start_h, end_h = meta["hours"]["start"], meta["hours"]["end"]
    height = (end_h - start_h) * HOUR_PX

    labels = []
    for h in range(start_h, end_h):
        top = (h - start_h) * HOUR_PX
        labels.append(
            f'<div class="absolute w-full" style="top: {top}px;">'
            f'<span class="text-warm-gray font-display font-semibold text-sm p-2 block">{h:02d}:00</span></div>'
        )
    time_col = f'<div class="relative">{"".join(labels)}</div>'

    stripe = ('style="background-image: repeating-linear-gradient(to bottom, transparent, '
              'transparent 99px, rgba(243,238,232,0.08) 99px, rgba(243,238,232,0.08) 100px);"')

    day_cols = []
    for day in DAYS:
        day_classes = layout_day([c for c in classes if c["day"] == day])
        blocks = "".join(desktop_block(c, meta, start_h) for c in day_classes)
        day_cols.append(f'<div class="relative border-l border-warm-light/50" {stripe}>{blocks}</div>')

    return (f'<div class="grid grid-cols-8" style="height: {height}px;">'
            f'{time_col}{"".join(day_cols)}</div>')


# ---------------------------------------------------------------------------
# Legend
# ---------------------------------------------------------------------------
def build_legend(data, classes) -> str:
    meta = data["meta"]
    used = {c["type"] for c in classes}
    items = []
    for key, t in meta["types"].items():
        if key not in used:
            continue
        items.append(
            '<div class="flex items-center gap-2">'
            f'<div class="w-4 h-4 rounded {t["bg"]} border {t["border"]}"></div>'
            f'<span class="text-warm-gray text-sm">{t["legend"]}</span></div>'
        )
    return "".join(items)


# ---------------------------------------------------------------------------
# Mobile day list
# ---------------------------------------------------------------------------
def coach_row_mobile(coaches, meta) -> str:
    if not coaches:
        return ""
    if len(coaches) == 1:
        c = meta["coaches"][coaches[0]]
        img = f'<img src="{c["img"]}" alt="" class="w-5 h-5 rounded-full object-cover">' if c.get("img") else ""
        return (f'<div class="flex items-center gap-2 mt-2">{img}'
                f'<span class="text-warm-gray text-sm">{esc(c["name"])}</span></div>')
    parts = []
    for i, slug in enumerate(coaches):
        c = meta["coaches"][slug]
        if i > 0:
            parts.append('<span class="text-warm-gray text-sm">&</span>')
        parts.append(
            '<div class="flex items-center gap-1.5">'
            f'<img src="{c["img"]}" alt="" class="w-5 h-5 rounded-full object-cover">'
            f'<span class="text-warm-gray text-sm">{c["short"]}</span></div>'
        )
    return f'<div class="flex items-center gap-2 mt-2">{"".join(parts)}</div>'


def mobile_block(c, meta) -> str:
    t = meta["types"][c["type"]]
    coaches = c.get("coaches", [])
    is_link = len(coaches) == 1 and meta["coaches"][coaches[0]].get("profile", True)
    base = f'{t["bg"]} border {t["border"]} rounded-lg p-4'
    cls = f'{base} block {t["hover"]} transition-colors' if is_link else base

    title = c["title"] + (f' {c["note"]}' if c.get("note") else "")
    inner = (f'<span class="{t["accent"]} font-display font-semibold text-sm">{c["start"]} – {c["end"]}</span>'
             f'<p class="font-display font-bold text-warm-dark mt-1">{title}</p>'
             f'{coach_row_mobile(coaches, meta)}')

    if is_link:
        return f'<a href="/coaches/{coaches[0]}/" class="{cls}">{inner}</a>'
    return f'<div class="{cls}">{inner}</div>'


def build_mobile(data, classes) -> str:
    meta = data["meta"]
    sections = []
    for day in DAYS:
        day_classes = sorted(
            [c for c in classes if c["day"] == day],
            key=lambda c: mins(c["start"]),
        )
        if not day_classes:
            continue
        blocks = "".join(mobile_block(c, meta) for c in day_classes)
        sections.append(
            '<div class="mb-8 fade-up">'
            f'<h2 class="font-display text-2xl font-bold text-warm-dark mb-4 pb-3 border-b-2 border-terracotta/20">{DAY_FULL[day]}</h2>'
            f'<div class="space-y-2">{blocks}</div></div>'
        )
    return "".join(sections)


# ---------------------------------------------------------------------------
# One panel per discipline group (toggled by the tabs on the page)
# ---------------------------------------------------------------------------
FILTERS = [
    ("all", "All classes"),
    ("grappling", "BJJ & Judo"),
    ("striking", "Striking & Taekwondo"),
    ("wellness", "Yoga & Mobility"),
]

COMPACT_CSS = """
/* KMA light, compact weekly timetable */
.kma-week{display:grid;gap:0;font-size:16px;line-height:1.3;color:#202428;background:#fff;border:1px solid #dedfe1;border-radius:8px;overflow:hidden}
.kma-week-header,.kma-week-day{display:grid;grid-template-columns:116px minmax(0,1.8fr) minmax(0,1fr);gap:10px;align-items:start}
.kma-week-header{background:#f4f4f2;padding:10px 12px;font-size:16px;font-weight:800;border-bottom:1px solid #dce0e2;color:#292c2f}
.kma-week-day{padding:8px 12px;border-bottom:1px solid #e1e3e5}
.kma-week-day:last-child{border-bottom:0}
.kma-week-day h3{margin:0;padding:6px 0;font-size:18px;font-weight:800;letter-spacing:0;color:#26282c}
.kma-week-classes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px 8px;align-content:start;min-width:0}
.kma-week-private{grid-template-columns:minmax(0,1fr)}
.kma-week-entry{display:block;padding:7px 8px;border-left:3px solid #bc3024;border-radius:3px;background:#faf9f7;color:#202428;text-decoration:none;min-width:0;line-height:1.28}
.kma-week-entry[data-discipline=yoga]{border-left-color:#287e74;background:#f0f8f6}
.kma-week-entry[data-discipline=striking]{border-left-color:#b28028;background:#fffaf0}
.kma-week-entry[data-discipline=taekwondo]{border-left-color:#6855a5;background:#f6f3fb}
.kma-week-entry[data-discipline=selfdefence]{border-left-color:#41769b;background:#f2f7fb}
.kma-week-entry[data-discipline=judo]{border-left-color:#63717c;background:#f3f5f6}
.kma-week-entry[data-discipline=karate]{border-left-color:#3f8a56;background:#f1f8f3}
.kma-week-entry:hover:is(a){outline:2px solid #bc3024;outline-offset:-2px}
.kma-week-name{display:block;font-size:17px;font-weight:750;color:#202428;overflow-wrap:break-word}
.kma-week-time{display:block;font-size:16px;line-height:1.35;font-weight:700;color:#a62b20;font-variant-numeric:tabular-nums}
.kma-week-coach{display:block;font-size:14px;font-weight:500;color:#4b5156;line-height:1.3}
.kma-week-empty{display:block;color:#697078;font-size:15px;padding:5px 0}
.kma-week-category{display:none;font-size:15px;font-weight:750;margin:3px 0 5px;color:#3f4448}
.kma-week.no-private .kma-week-header,.kma-week.no-private .kma-week-day{grid-template-columns:116px minmax(0,1fr)}
.kma-week.no-private .kma-week-header>div:last-child,.kma-week.no-private .kma-week-private-wrapper{display:none}
.kma-week.no-private .kma-week-classes{grid-template-columns:repeat(3,minmax(0,1fr))}
.kma-schedule-hero{background:#f6f6f4!important;padding:34px 18px 26px;text-align:center;color:#202428!important;border-bottom:1px solid #e3e5e6}
.kma-schedule-hero h1{font-size:clamp(34px,4.5vw,54px);line-height:1.06;font-weight:850;margin:0 0 8px;color:#202428}
.kma-schedule-hero p{font-size:17px;line-height:1.4;margin:0;color:#50565a}
.kma-schedule-section{background:#fff!important;padding:18px 0 35px;color:#202428!important}
.kma-schedule-section .loc-tab{padding:10px 13px;background:#fafaf9;border-radius:5px}
.kma-schedule-section .loc-tab[aria-selected=true]{background:#fff1ee}
.kma-schedule-section .schedule-tab{padding:9px 15px;letter-spacing:0;font-size:16px;text-transform:none;border-radius:5px}
.kma-schedule-section .schedule-tab[aria-selected=true]{background:#b82c21;color:#fff}
.kma-schedule-section [data-loc-only]{font-size:15px;margin-bottom:12px}
.kma-schedule-section [data-group-tabs]{margin-bottom:12px}
#schedule{background:#fff!important;color:#202428!important}
#schedule .tabs {border-color:#dddfe1;border-radius:5px}
#schedule .tabs button{font-size:16px;padding:8px 12px;letter-spacing:0;text-transform:none;font-weight:700}
#schedule .tabs button[aria-selected=true]{background:#b82c21;color:#fff}
#schedule .head-row{margin-bottom:14px}
#schedule [data-home-panel][hidden]{display:none!important}
@media(min-width:901px) and (max-width:1150px){.kma-week-header,.kma-week-day{grid-template-columns:94px minmax(0,1.6fr) minmax(0,1fr);gap:7px;padding-left:8px;padding-right:8px}.kma-week-name{font-size:16px}}
@media(max-width:900px){
 .kma-week-header{display:none}
 .kma-week-day,.kma-week.no-private .kma-week-day{grid-template-columns:1fr;gap:5px;padding:9px 10px}
 .kma-week-day h3{font-size:19px;padding:0 0 3px}
 .kma-week-category{display:block}
 .kma-week.no-private .kma-week-classes{grid-template-columns:repeat(2,minmax(0,1fr))}
 .kma-week-private{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media(max-width:470px){
 .kma-week-classes,.kma-week-private,.kma-week.no-private .kma-week-classes{grid-template-columns:1fr}
 .kma-week-day{padding:9px}
 .kma-week-entry{padding:5px 8px}
 .kma-week-name{font-size:17px}
 .kma-week-time{font-size:16px}
}
"""

def filter_classes(classes, key):
    return classes if key == "all" else [c for c in classes if group_of(c["type"]) == key]

def appointment(c):
    return c["type"] in {"striking", "selfdefence"} or bool(re.search(r"appointment|1-on-1|private", c.get("note", ""), re.I))

def week_entries(classes, meta, compact=False):
    if not classes:
        return '<span class="kma-week-empty">&mdash;</span>'
    grouped = []
    for c in sorted(classes, key=lambda x: (mins(x["start"]), mins(x["end"]))):
        key = (c["title"], tuple(c.get("coaches", [])), c["type"], appointment(c))
        # Merge only availability windows for the same private lesson and coach.
        existing = next((x for x in grouped if x["key"] == key and appointment(c)), None)
        if existing:
            existing["times"].append(f'{c["start"]}–{c["end"]}')
        else:
            grouped.append({"key": key, "class": c, "times": [f'{c["start"]}–{c["end"]}']})
    result = []
    for item in grouped:
        c = item["class"]
        coach_ids = c.get("coaches", [])
        coach = " &amp; ".join(esc(meta["coaches"][i]["short" if compact else "name"]) for i in coach_ids)
        note = "1-on-1" if c["type"] == "striking" else "By appointment" if appointment(c) else ""
        extra = " · ".join(x for x in (note, coach) if x)
        name = esc(c["title"])
        times = "<br>".join(esc(x) for x in item["times"])
        content = f'<span class="kma-week-name">{name}</span><span class="kma-week-time">{times}</span>'
        if extra:
            content += f'<span class="kma-week-coach">{extra}</span>'
        attrs = f'class="kma-week-entry" data-discipline="{esc(c["type"])}"'
        if len(coach_ids) == 1 and meta["coaches"][coach_ids[0]].get("profile", True) and not compact:
            result.append(f'<a {attrs} href="/coaches/{coach_ids[0]}/">{content}</a>')
        else:
            result.append(f'<div {attrs}>{content}</div>')
    return "".join(result)

def compact_week(data, classes, compact=False):
    has_private = any(appointment(c) for c in classes)
    rows = []
    for day in DAYS:
        day_classes = [c for c in classes if c["day"] == day]
        if not day_classes:
            continue
        group = week_entries([c for c in day_classes if not appointment(c)], data["meta"], compact)
        private = week_entries([c for c in day_classes if appointment(c)], data["meta"], compact)
        rows.append(
            f'<section class="kma-week-day" aria-label="{DAY_FULL[day]}">'
            f'<h3>{DAY_FULL[day]}</h3>'
            '<div><p class="kma-week-category">Group classes</p>'
            f'<div class="kma-week-classes">{group}</div></div>'
            '<div class="kma-week-private-wrapper"><p class="kma-week-category">Private lessons &amp; appointments</p>'
            f'<div class="kma-week-classes kma-week-private">{private}</div></div></section>'
        )
    no_private = "" if has_private else " no-private"
    return (f'<div class="kma-week{no_private}">'
            '<div class="kma-week-header" aria-hidden="true"><div>Day</div><div>Group classes</div>'
            '<div>Private lessons &amp; appointments</div></div>'
            + "\n".join(rows) + '</div>')

def build_panel(data, loc, group, classes, first) -> str:
    hidden = "" if first else "hidden"
    return (f'<div data-panel="{loc}-{group}" data-loc="{loc}" data-group="{group}" role="tabpanel" class="{hidden}">'
            + compact_week(data, classes) + '</div>')

def with_compact_css(page):
    css = '<style id="kma-compact-schedule">' + COMPACT_CSS + '</style>'
    if '<style id="kma-compact-schedule">' in page:
        return re.sub(r'<style id="kma-compact-schedule">.*?</style>', lambda _: css, page, flags=re.S)
    return page.replace('</head>', css + '\n</head>', 1)


def replace_region(html: str, name: str, body: str, page: Path = PAGE) -> str:
    start, end = f"<!-- SCHEDULE:{name}:START -->", f"<!-- SCHEDULE:{name}:END -->"
    if start not in html or end not in html:
        raise SystemExit(f"Marker {name} not found in {page}")
    pat = re.compile(re.escape(start) + r".*?" + re.escape(end), re.S)
    return pat.sub(lambda _: f"{start}\n{body}\n    {end}", html)


# ---------------------------------------------------------------------------
# Location page list (e.g. /locations/wack-wack/): one row per class, by day
# ---------------------------------------------------------------------------
LOCATION_PAGES = {"wackwack": ROOT / "locations" / "wack-wack" / "index.html"}


def build_location_list(data, classes) -> str:
    meta = data["meta"]
    rows = []
    for day in DAYS:
        for c in sorted((c for c in classes if c["day"] == day), key=lambda c: mins(c["start"])):
            who = " &amp; ".join(esc(meta["coaches"][s]["name"]) for s in c.get("coaches", []))
            sub = esc(c["title"]) + (f" &middot; {who}" if who else "")
            rows.append(
                '<div class="flex items-center justify-between gap-4 p-5">'
                f'<div><p class="font-display font-bold text-warm-dark">{DAY_FULL[day]}</p>'
                f'<p class="text-warm-gray text-sm">{sub}</p></div>'
                '<span class="text-accent font-display font-semibold tabular-nums whitespace-nowrap">'
                f'{c["start"]} – {c["end"]}</span></div>'
            )
    if not rows:
        rows.append('<div class="p-5 text-center text-warm-gray">Schedule coming soon.</div>')
    return ('<div class="bg-surface rounded-lg border border-warm-light divide-y divide-warm-light fade-up">'
            f'{"".join(rows)}</div>')


# ---------------------------------------------------------------------------
# Homepage summary: compact day-by-day table per discipline tab, Makati only
# (Wack Wack classes live on the full timetable and the location page).
# ---------------------------------------------------------------------------
EVENING_FROM = 16 * 60  # classes starting at/after 16:00 go in the Evening column


def esc(s: str) -> str:
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def home_tags(c) -> str:
    t, title = c["type"], c["title"].lower()
    tags = []
    if "beginner" in title:
        tags.append(("Beginners", ""))
    if "kids" in title:
        tags.append(("Kids", ""))
    if t == "judo" and "bjj" not in title:
        tags.append(("Judo", " g"))
    if c.get("note") and "group" not in c["note"].lower():
        tags.append((c["note"], " g"))
    return "".join(f' <span class="tag{cls}">{esc(n)}</span>' for n, cls in tags)


def home_cell(classes, meta) -> str:
    if not classes:
        return '<span class="muted">&mdash;</span>'
    out = []
    for c in classes:
        title = " ".join(c["title"].split())
        who = " &amp; ".join(esc(meta["coaches"][s]["short"]) for s in c.get("coaches", []))
        small = f'{c["start"]}–{c["end"]}' + (f" · {who}" if who else "")
        out.append(f'<span class="cls">{esc(title)}{home_tags(c)}<small>{small}</small></span>')
    return "".join(out)


def build_home(data) -> str:
    makati = [c for c in data["classes"] if c["location"] == LOCATIONS[0]["key"]]
    panels = []
    for i, (key, _label) in enumerate(FILTERS):
        hidden = "" if i == 0 else " hidden"
        group = filter_classes(makati, key)
        panels.append(f'<div data-home-panel="{key}" role="tabpanel"{hidden}>'
                      + compact_week(data, group, compact=True) + '</div>')
    return "\n".join(panels)


def main() -> None:
    data = json.loads(DATA.read_text())
    data["classes"] = prepare(data["classes"])
    html = PAGE.read_text()
    # Keep the default all-disciplines view and filters synchronized.
    tabs = "".join(f'<button type="button" role="tab" data-tab="{key}" class="schedule-tab font-display font-bold transition-colors" aria-selected="{str(key == "all").lower()}">{esc(label)}</button>' for key, label in FILTERS)
    html = re.sub(r'(<div class="inline-flex[^"]*" role="tablist" aria-label="Schedule type">).*?(</div>)',
                  lambda m: m.group(1) + tabs + m.group(2), html, count=1, flags=re.S)
    html = with_compact_css(html)
    panels = []
    for loc in LOCATIONS:
        location_classes = [c for c in data["classes"] if c["location"] == loc["key"]]
        filters = FILTERS if loc["key"] == "makati" else FILTERS[:1]
        for key, _label in filters:
            classes = filter_classes(location_classes, key)
            if classes:
                panels.append(build_panel(data, loc["key"], key, classes, not panels))
    html = replace_region(html, "PANELS", "\n".join(panels))
    PAGE.write_text(html)

    for loc, page in LOCATION_PAGES.items():
        classes = [c for c in data["classes"] if c["location"] == loc]
        ph = replace_region(page.read_text(), "LIST", build_location_list(data, classes), page)
        page.write_text(ph)

    home = HOME.read_text()
    home_tabs = "".join(f'<button type="button" role="tab" data-home-tab="{key}" aria-selected="{str(key == "all").lower()}">{esc(label)}</button>' for key, label in FILTERS)
    home = re.sub(r'(<div class="tabs" role="tablist" aria-label="Schedule type">).*?(</div>)',
                  lambda m: m.group(1) + home_tabs + m.group(2), home, count=1, flags=re.S)
    home = with_compact_css(home)
    start, end = "<!-- HOME:SCHEDULE:START -->", "<!-- HOME:SCHEDULE:END -->"
    if start not in home or end not in home:
        raise SystemExit(f"Marker HOME:SCHEDULE not found in {HOME}")
    home = re.sub(re.escape(start) + r".*?" + re.escape(end),
                  lambda _: f"{start}\n{build_home(data)}\n    {end}", home, flags=re.S)
    HOME.write_text(home)
    counts = ", ".join(
        f'{loc["key"]}: {sum(c["location"] == loc["key"] for c in data["classes"])}' for loc in LOCATIONS
    )
    print(f"Rebuilt {PAGE.relative_to(ROOT)} from {DATA.relative_to(ROOT)} "
          f"({len(data['classes'])} classes — {counts})")


if __name__ == "__main__":
    main()


