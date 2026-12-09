#!/usr/bin/env python3
"""Record live match data from the premierleague.com backend and ESPN as JSON lines.

Each line has `rx` (UTC time it was received). `state` lines are written when a match's status,
minute or score changes; `event` lines once per new timeline event, with the source's own real
event time in `t_event`, so a source's delay is `rx - t_event`. See data-sources.md.

Example (one Premier League match on both sources; find the IDs in the matches list and
the ESPN scoreboard, see data-sources.md):
  python3 live-record.py out.jsonl --until 2026-12-12T17:30:00+00:00 \
      --comp 8 --season 2026 --matchweek 15 --pl <matchId>:LIV-ARS \
      --espn-league eng.1 --espn <eventId>:LIV-ARS

Run it on a machine that stays on for the whole match. Standard library only.
"""
import argparse, datetime, json, time, urllib.request

PL = 'https://sdp-prem-prod.premier-league-prod.pulselive.com/api'
ESPN = 'https://site.api.espn.com/apis/site/v2/sports/soccer'


def pairs(values):
    return dict(v.split(':', 1) for v in values or [])


def now():
    return datetime.datetime.now(datetime.timezone.utc)


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'split-flap-live-record'})
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.load(r), r.headers.get('Age')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('out')
    ap.add_argument('--until', required=True, help='stop time, ISO 8601 with offset')
    ap.add_argument('--comp', default='8', help='premierleague.com competition (8 PL, 1 FA Cup, 2 League Cup, 5 UCL, 6 UEL)')
    ap.add_argument('--season', default='2026')
    ap.add_argument('--matchweek', required=True)
    ap.add_argument('--pl', nargs='*', help='premierleague.com matchId:label')
    ap.add_argument('--espn-league', default='eng.1')
    ap.add_argument('--espn', nargs='*', help='ESPN event id:label')
    ap.add_argument('--every', type=float, default=3, help='seconds between polls')
    a = ap.parse_args()
    end = datetime.datetime.fromisoformat(a.until)
    watch_pl, watch_espn = pairs(a.pl), pairs(a.espn)
    out = open(a.out, 'a')
    last, seen, tick = {}, set(), 0

    def emit(**k):
        k['rx'] = now().isoformat(timespec='milliseconds')
        out.write(json.dumps(k) + '\n')
        out.flush()

    def changed(key, val):
        if last.get(key) == val:
            return False
        last[key] = val
        return True

    while now() < end:
        tick += 1
        if watch_pl:
            try:
                d, age = get(f'{PL}/v2/matches?competition={a.comp}&season={a.season}&matchweek={a.matchweek}&_limit=50')
                for m in d['data']:
                    g = watch_pl.get(m['matchId'])
                    if g:
                        st = dict(period=m['period'], clock=m.get('clock'), h=m['homeTeam'].get('score'),
                                  a=m['awayTeam'].get('score'), hr=m['homeTeam'].get('redCards'), ar=m['awayTeam'].get('redCards'))
                        if changed(('pl', g), st):
                            emit(src='PL', kind='state', game=g, age=age, **st)
            except Exception as e:
                emit(src='PL', kind='error', err=str(e))
            if tick % 2 == 0:
                for mid, g in watch_pl.items():
                    try:
                        tl, _ = get(f'{PL}/v1/matches/{mid}/timeline')
                        for ev in tl:
                            # Event times get revised by a few seconds: key on type, team and player.
                            key = ('pl', mid, ev.get('eventType'), ev.get('teamId'), ev.get('playerId'), ev.get('periodId'))
                            if key in seen:
                                continue
                            seen.add(key)
                            emit(src='PL', kind='event', game=g, type=ev.get('eventType'), minute=ev.get('minutes'),
                                 seconds=ev.get('seconds'), team=ev.get('teamId'), player=ev.get('playerId'),
                                 t_event=ev.get('isoTimestampUtc'))
                    except Exception as e:
                        emit(src='PL', kind='error', game=g, err=str(e))
        if watch_espn:
            try:
                d, age = get(f'{ESPN}/{a.espn_league}/scoreboard')
                for e in d['events']:
                    g = watch_espn.get(e['id'])
                    if g:
                        c = e['competitions'][0]
                        cs = {x['homeAway']: x for x in c['competitors']}
                        st = dict(status=e['status']['type']['name'], period=e['status'].get('period'),
                                  clock=e['status'].get('displayClock'), h=cs['home'].get('score'),
                                  a=cs['away'].get('score'), ndet=len(c.get('details', [])))
                        if changed(('espn', g), st):
                            emit(src='ESPN', kind='state', game=g, age=age, **st)
            except Exception as e:
                emit(src='ESPN', kind='error', err=str(e))
            if tick % 3 == 0:
                for eid, g in watch_espn.items():
                    try:
                        s, _ = get(f'{ESPN}/{a.espn_league}/summary?event={eid}')
                        for k in s.get('keyEvents', []):
                            key = ('espn', eid, k.get('id'))
                            if key in seen:
                                continue
                            seen.add(key)
                            emit(src='ESPN', kind='event', game=g, type=k['type']['text'],
                                 clock=k.get('clock', {}).get('displayValue'), team=k.get('team', {}).get('displayName'),
                                 t_event=k.get('wallclock'), text=k.get('text'))
                    except Exception as e:
                        emit(src='ESPN', kind='error', game=g, err=str(e))
        time.sleep(a.every)


if __name__ == '__main__':
    main()
