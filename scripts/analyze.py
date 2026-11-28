#!/usr/bin/env python3
"""
Analyze r/SolarPH posts and comments, rank by helpfulness,
categorize into beginner-friendly topics, and export top 40 threads
(+ top 5 comments per thread) into data/categorized/*.json.
"""

from __future__ import annotations

import json
import re
from collections import defaultdict
from pathlib import Path
from typing import Any


ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
POSTS_FILE = DATA_DIR / "solarph_posts.jsonl"
COMMENTS_FILE = DATA_DIR / "solarph_comments.jsonl"
OUT_DIR = DATA_DIR / "categorized"


CATEGORY_RULES: dict[str, list[tuple[str, int]]] = {
    "01-start-here": [
        (r"\bgrid[- ]?tie\b", 4),
        (r"\bhybrid\b", 3),
        (r"\boff[- ]?grid\b", 4),
        (r"\bsizing\b|\bsize\b|\bkwp\b|\bkw\b", 2),
        (r"\bbeginner\b|\bnewbie\b|\bstarting\b|\bstart\b|\bguide\b", 3),
        (r"\bmeralco\b.*\b(coop|ec|provincial)\b|\belectric coop\b|\bbatelec\b|\bveco\b|\bdlpc\b|\bpaleCo\b|\bpelco\b|\bmore power\b", 3),
        (r"\bmonthly bill\b|\belectric bill\b|\bkwh\b|\baircon\b|\bappliance", 2),
        (r"\bdaytime\b|\bnighttime\b|\bconsumption\b|\bload\b", 2),
        (r"\b1mw\b|\bsuccess\b|\bswitch to solar\b|\bworth it\b", 1),
    ],
    "02-hardware-pickers": [
        (r"\bsolis\b|\bdeye\b|\bgrowatt\b|\bluxpower\b|\bgoodwe\b|\bhuawei\b|\bhoymiles\b|\bsrne\b|\bpowmr\b|\bmust\b|\bvoltronic\b|\bsun2000\b", 5),
        (r"\bdyness\b|\bpylontech\b|\blvtopsun\b|\blifepo4\b|\blfp\b|\bseplos\b|\bjk bms\b|\bjbd\b|\beve\b|\bcatl\b", 5),
        (r"\bcanadian solar\b|\bjinko\b|\bja solar\b|\blongi\b|\btrina\b|\bjinergy\b|\baiko\b|\btier[- ]?1\b", 5),
        (r"\binverter\b|\bmicroinverter\b|\bstring inverter\b|\bhybrid inverter\b", 3),
        (r"\bbattery\b|\bbatteries\b|\b48v\b|\b51\.2v\b|\b24v\b|\b12v\b|\b100ah\b|\b200ah\b|\b280ah\b|\b314ah\b|\b5kwh\b|\b10kwh\b|\b15kwh\b", 3),
        (r"\bpanel\b|\bpanels\b|\bmonocrystalline\b|\bbifacial\b|\bn[- ]?type\b|\btopcon\b|\bmppt\b", 2),
    ],
    "03-costs-and-installers": [
        (r"\bquote\b|\bquotation\b|\bpresyo\b|\bmagkano\b|\bcost\b|\bprice\b|\bbudget\b|\bphp\b|₱", 4),
        (r"\bper kwp\b|\bturnkey\b|\bdiy\b|\binstaller\b|\bcontractor\b|\bsupplier\b|\bcompany\b|\bcompanies\b", 4),
        (r"\broi\b|\bpayback\b|\bbreak[- ]?even\b|\binvestment\b|\bsavings\b|\bloan\b|\bpag-ibig\b|\bsss\b", 3),
        (r"\bpec\b|\bphilippine electrical code\b|\bwarranty\b|\bafter[- ]?sales\b|\breliable\b|\brecommend", 3),
        (r"\bshopee\b|\blazada\b|\balibaba\b|\bshipping\b", 2),
    ],
    "04-net-metering-and-permits": [
        (r"\bnet[- ]?meter(?:ing)?\b", 6),
        (r"\bbi[- ]?directional\b|\bzero[- ]?export\b|\bexport limit\b|\bguerilla\b|\bunregistered\b", 5),
        (r"\bpermit\b|\bbuilding permit\b|\belectrical permit\b|\bcfei\b|\bcei\b|\berc\b|\bocc\b|\blgu\b|\bobO\b", 5),
        (r"\bmeralco\b.*\b(apply|application|process|requirement|timeline|inspection|meter)\b", 5),
        (r"\belectric coop\b|\bdistribution utility\b|\bdu\b|\brec\b|\byellow card\b|\bsingle line diagram\b|\bsld\b", 4),
        (r"\bexport\b|\bcredit\b|\bnet billing\b", 2),
    ],
    "05-troubleshooting-and-faqs": [
        (r"\bgrounding\b|\bground rod\b|\bspd\b|\bsurge\b|\blightning\b|\bearthing\b", 5),
        (r"\bbms\b|\bsoc\b|\bdod\b|\bcanbus\b|\brs485\b|\bcommunication\b|\bfloat\b|\bbulk\b|\bequaliz", 5),
        (r"\berror\b|\bfault\b|\balarm\b|\btrip(?:ping)?\b|\bbreaker\b|\bfuse\b|\brcbo\b|\bmcb\b|\bmccb\b", 4),
        (r"\bshading\b|\bshade\b|\bflicker\b|\bpartially on\b|\bct clamp\b|\breverse polarity\b|\bovervoltage\b", 5),
        (r"\bproblem\b|\bissue\b|\bhelp\b|\bnasunog\b|\bfire\b|\bburn\b|\bhot\b|\boverheat\b|\bwiring\b", 3),
        (r"\bfaq\b|\bmaintenance\b|\bclean(?:ing)?\b|\btyphoon\b|\bbagyo\b|\bwind\b|\broof\b|\bleak\b", 3),
    ],
}

COMPILED_RULES: dict[str, list[tuple[re.Pattern[str], int]]] = {
    cat: [(re.compile(pattern, re.IGNORECASE), weight) for pattern, weight in rules]
    for cat, rules in CATEGORY_RULES.items()
}


def load_jsonl(path: Path) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            records.append(json.loads(line))
    return records


def score_category(title: str, selftext: str, comment_bodies: list[str]) -> tuple[str | None, dict[str, int]]:
    text_body = f"{selftext}\n" + "\n".join(comment_bodies)
    scores: dict[str, int] = {}
    for cat, patterns in COMPILED_RULES.items():
        total = 0
        for regex, weight in patterns:
            if regex.search(title):
                total += weight * 2
            if regex.search(text_body):
                total += weight
        scores[cat] = total

    best_cat = max(scores, key=lambda k: scores[k])
    if scores[best_cat] <= 0:
        return None, scores
    return best_cat, scores


def clean_text(text: str | None, max_len: int = 4000) -> str:
    if not text:
        return ""
    cleaned = text.strip()
    if cleaned in ("[deleted]", "[removed]"):
        return ""
    if len(cleaned) > max_len:
        return cleaned[:max_len] + "..."
    return cleaned


def main() -> None:
    if not POSTS_FILE.exists() or not COMMENTS_FILE.exists():
        raise FileNotFoundError(
            f"Missing input files in {DATA_DIR}. Expected solarph_posts.jsonl and solarph_comments.jsonl."
        )

    posts = load_jsonl(POSTS_FILE)
    comments = load_jsonl(COMMENTS_FILE)

    comments_by_post: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for c in comments:
        link_id = str(c.get("link_id") or "")
        if link_id.startswith("t3_"):
            post_id = link_id[3:]
        else:
            post_id = link_id
        body = clean_text(c.get("body"))
        if not body:
            continue
        comments_by_post[post_id].append(
            {
                "id": c.get("id"),
                "score": int(c.get("score") or 0),
                "body": body,
                "created_utc": int(c.get("created_utc") or 0),
            }
        )

    for post_id in comments_by_post:
        comments_by_post[post_id].sort(key=lambda x: x["score"], reverse=True)

    categorized: dict[str, list[dict[str, Any]]] = defaultdict(list)
    uncategorized_count = 0

    for p in posts:
        post_id = str(p.get("id") or "")
        title = clean_text(p.get("title"), max_len=500)
        selftext = clean_text(p.get("selftext"), max_len=5000)
        if not title:
            continue

        score = int(p.get("score") or 0)
        num_comments = int(p.get("num_comments") or 0)
        helpfulness = score + num_comments * 2

        linked_comments = comments_by_post.get(post_id, [])
        comment_bodies = [c["body"] for c in linked_comments[:10]]

        best_cat, cat_scores = score_category(title, selftext, comment_bodies)
        if best_cat is None:
            uncategorized_count += 1
            continue

        categorized[best_cat].append(
            {
                "id": post_id,
                "title": title,
                "selftext": selftext,
                "score": score,
                "num_comments": num_comments,
                "helpfulness": helpfulness,
                "created_utc": int(p.get("created_utc") or 0),
                "category_scores": cat_scores,
                "top_comments": linked_comments[:5],
            }
        )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    summary: dict[str, Any] = {
        "total_posts": len(posts),
        "total_comments": len(comments),
        "uncategorized_posts": uncategorized_count,
        "categories": {},
    }

    for cat in sorted(CATEGORY_RULES.keys()):
        threads = categorized.get(cat, [])
        threads.sort(key=lambda t: t["helpfulness"], reverse=True)
        top_threads = threads[:40]

        out_path = OUT_DIR / f"{cat}.json"
        with out_path.open("w", encoding="utf-8") as f:
            json.dump(
                {
                    "category": cat,
                    "total_matched": len(threads),
                    "exported_count": len(top_threads),
                    "threads": top_threads,
                },
                f,
                ensure_ascii=False,
                indent=2,
            )

        summary["categories"][cat] = {
            "total_matched": len(threads),
            "exported_count": len(top_threads),
            "top_helpfulness": top_threads[0]["helpfulness"] if top_threads else 0,
        }

    with (OUT_DIR / "_summary.json").open("w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)

    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
