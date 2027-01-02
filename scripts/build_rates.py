#!/usr/bin/env python3
"""Render subtle aligned pricing lists from data/rates.json (nightly-safe)."""
from __future__ import annotations
import json, re
from html import escape
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
DATA=ROOT/'data/rates.json';PAGE=ROOT/'rates/index.html';HOME=ROOT/'index.html'
GROUPS=(('Getting started','Monthly training'),('Monthly session packages','Yoga & Mobility','Private training'))
def fmt_price(p):
    s=str(p).strip(); n=re.sub(r'[₱,\s]','',s)
    if re.fullmatch(r'\d+(\.\d+)?',n):
        v=float(n); return f'₱{int(v):,}' if v==int(v) else f'₱{v:,.2f}'
    return escape(s)
def row(c,home=False):
    label=escape(c.get('display_label',c['plan']));desc=escape(c['description']);price=fmt_price(c['price'])
    return f'<div class="price-line"><dt><span>{label}</span>'+ (f'<small>{desc}</small>' if desc else '')+f'</dt><dd>{price}</dd></div>'
def build_rates(data):
    by={}
    for c in data['cards']:by.setdefault(c.get('display_group',c['section']),[]).append(c)
    known=set(sum((list(g) for g in GROUPS),[]))
    unknown=set(by)-known
    if unknown: raise ValueError(f'Unrecognized pricing groups: {unknown}')
    def group(title):
        if title not in by:return ''
        return f'<section class="price-group"><h2>{escape(title)}</h2><dl>'+''.join(row(c) for c in by[title])+'</dl></section>'
    return '<section class="bg-ink subtle-rates"><div class="rates-wrap"><p class="rates-note">All prices in Philippine pesos. Martial arts session packs are monthly (30 days); Yoga &amp; Mobility has separate pack validity.</p><div class="rates-columns">'+''.join('<div>'+''.join(group(t) for t in col)+'</div>' for col in GROUPS)+'</div><p class="rates-note rates-bottom">For family rates, training combinations and private lesson enquiries, <a href="/contact/">contact us.</a></p></div></section>'
def build_home(data):
    selected=[c for c in data['cards'] if c.get('home_feature')]
    membership=next(c for c in data['cards'] if c['section']=='Membership')
    return '<div class="home-rates-list"><dl>'+''.join(row(c,True) for c in selected)+'</dl><div class="home-rates-note"><p>One-time membership: <strong>'+fmt_price(membership['price'])+'</strong>. '+escape(membership['description'])+'</p><p>Speak to our team at the gym or on Messenger. Our coaches will guide you.</p><a class="rates-more" href="/rates/">View all rates →</a><a class="rates-more" href="/start/">Start training →</a></div></div>'
def replace(html,start,end,body):
    assert start in html and end in html
    return re.sub(re.escape(start)+r'.*?'+re.escape(end),lambda m:f'{start}\n{body}\n{end}',html,count=1,flags=re.S)
def main():
    data=json.loads(DATA.read_text());PAGE.write_text(replace(PAGE.read_text(),'<!-- RATES:START -->','<!-- RATES:END -->',build_rates(data)));HOME.write_text(replace(HOME.read_text(),'<!-- HOME:RATES:START -->','<!-- HOME:RATES:END -->',build_home(data)))
    print('Rebuilt compact rates and homepage from',DATA.relative_to(ROOT))
if __name__=='__main__':main()
