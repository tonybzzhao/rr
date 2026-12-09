"""Check scheduled access to city stations using the passenger map and timetable.

Pass a previous RR Info directory with --compare to fail on new or worsened
detours. --csv writes every measured journey, including those that pass.
"""
import argparse
import csv
import heapq
import json
import math
import sys
import subprocess
import tempfile
from collections import defaultdict
from pathlib import Path


def constant(text, name):
    marker = "const " + name + "="
    return json.JSONDecoder().raw_decode(text.split(marker, 1)[1])[0]


def shortest_paths(graph, start):
    distance = {start: 0.0}
    queue = [(0.0, start)]
    while queue:
        length, station = heapq.heappop(queue)
        if length != distance[station]:
            continue
        for neighbor, weight in graph[station].items():
            new_length = length + weight
            if new_length < distance.get(neighbor, math.inf):
                distance[neighbor] = new_length
                heapq.heappush(queue, (new_length, neighbor))
    return distance


def measure(site, centres):
    app = (site / "js/app.js").read_text()
    data = (site / "js/trains.js").read_text()
    graph = constant(app, "GRAPH")
    stations = constant(app, "STATIONS")
    points = graph["pts"]
    scale = graph["unitsPerKilometre"]
    by_name = {s["name"]: s for s in stations}
    by_id = {s["station_id"]: s for s in stations}
    centres = [by_id[k] for k in centres]
    centre_names = {s["name"] for s in centres}
    routes = {}
    forward = defaultdict(dict)
    reverse = defaultdict(dict)
    direct = defaultdict(int)

    def connect(a, b, length):
        forward[a][b] = min(length, forward[a].get(b, math.inf))
        reverse[b][a] = forward[a][b]

    for row in constant(data, "RR_PATTERNS") + constant(data, "TRAINS"):
        route_id = row["mp"]
        if route_id not in routes:
            path = []
            for link, first, last in graph["paths"][route_id]:
                part = graph["links"][link][min(first, last):max(first, last) + 1]
                if first > last:
                    part.reverse()
                if path and part[0] != path[-1]:
                    raise ValueError(f"Disconnected passenger route {route_id}")
                path.extend(part[1:] if path else part)
            lengths = [0.0]
            for a, b in zip(path, path[1:]):
                lengths.append(lengths[-1] + math.dist(points[a], points[b]) / scale)
            routes[route_id] = (path, lengths)
        path, lengths = routes[route_id]
        calls = row.get("stops") or [s for s, _ in row["route"]]
        offsets = []
        at = 0
        for s in calls:
            vertex = row.get("callPoints", {}).get(s, by_name[s]["pt"])
            at = path.index(vertex, at)
            offsets.append(lengths[at])
        for i, (a, b) in enumerate(zip(calls, calls[1:])):
            connect(a, b, offsets[i + 1] - offsets[i])
        count = len(row.get("starts", [0]))
        for i, hub in enumerate(calls):
            if hub in centre_names:
                for other in set(calls[:i]):
                    direct[other, hub] += count
                for other in set(calls[i + 1:]):
                    direct[hub, other] += count

    for walk in graph.get("walkTransfers", []):
        a, b = walk["a"], walk["b"]
        if a != b and a in by_name and b in by_name:
            connect(a, b, walk["meters"] / 1000)
            connect(b, a, walk["meters"] / 1000)

    catchments = defaultdict(list)
    for station in stations:
        p = points[station["pt"]]
        distance, hub = min((math.dist(p, points[h["pt"]]) / scale, h["name"]) for h in centres)
        if station["name"] != hub:
            catchments[hub].append((station, distance))
    result = {}
    for hub, nearby in catchments.items():
        outbound = shortest_paths(forward, hub)
        inbound = shortest_paths(reverse, hub)
        for s, separation in nearby:
            name = s["name"]
            route = max(outbound.get(name, math.inf), inbound.get(name, math.inf))
            result[s["station_id"]] = dict(
                station=name, city=hub, separation_km=round(separation, 2),
                rideable_km=round(route, 2),
                daily_inbound_direct=direct[name, hub],
                daily_outbound_direct=direct[hub, name],
                detour=route > 1.6 * separation and route - separation >= 8,
            )
    return result


def regressions(before, after):
    issues = []
    for key, previous in before.items():
        if key not in after:
            issues.append(f"{previous['station']} disappeared from the catchment audit")
    for key, current in after.items():
        prev = before.get(key)
        if not current["detour"]:
            continue
        worsened = not prev or not prev["detour"]
        if prev and current["city"] == prev["city"]:
            worsened |= current["rideable_km"] > prev["rideable_km"] + 1
            for direction in ("daily_inbound_direct", "daily_outbound_direct"):
                worsened |= current[direction] == 0 and prev[direction] > 0
        if worsened:
            issues.append(f"{current['station']} – {current['city']}: "
                          f"{current['rideable_km']} km by rail for {current['separation_km']} km")
    return issues


def check_before_publish(site):
    """Check changed passenger data against the last committed edition."""
    try:
        previous = subprocess.run(
            ["git", "-C", str(site), "rev-parse", "--verify", "HEAD"],
            capture_output=True, check=True, text=True,
        ).stdout.strip()
    except (FileNotFoundError, subprocess.CalledProcessError):
        return
    files = ["js/app.js", "js/trains.js"]
    status = subprocess.run(["git", "-C", str(site), "diff", "--quiet", previous, "--", *files])
    if status.returncode == 0:
        return
    if status.returncode != 1:
        raise RuntimeError("Unable to check the previous passenger data")
    centres = json.loads(Path(__file__).with_name("city_station_ids.json").read_text())
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        (root / "js").mkdir()
        for name in files:
            data = subprocess.check_output(["git", "-C", str(site), "show", f"{previous}:{name}"])
            (root / name).write_bytes(data)
        issues = regressions(measure(root, centres), measure(site, centres))
    if issues:
        raise SystemExit("City access regressions\n" + "\n".join(issues))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path)
    parser.add_argument("--compare", type=Path)
    parser.add_argument("--csv", type=Path)
    args = parser.parse_args()
    centres = json.loads(Path(__file__).with_name("city_station_ids.json").read_text())
    current = measure(args.site, centres)
    if args.csv:
        with args.csv.open("w", newline="") as f:
            out = csv.DictWriter(f, fieldnames=list(next(iter(current.values()))))
            out.writeheader()
            out.writerows(sorted(current.values(), key=lambda r: (r["city"], r["station"])))
    print(f"Checked {len(current)} station catchments around {len(centres)} city stations")
    if args.compare:
        issues = regressions(measure(args.compare, centres), current)
        for message in issues:
            print(message, file=sys.stderr)
        return bool(issues)
    return False


if __name__ == "__main__":
    sys.exit(main())
