"""Adopt, verify, or invalidate the private append-only publication baseline."""

import argparse
import json
import math
import sys
from pathlib import Path

from . import append_only
from .check_cdn import verify_live
from .incremental import UpdateStopped
from .model import SEASON
from .publishing import read_pair, stage
from .store import connect
from .update import ROOT, quota_attestation, update_lock

PROJECT = "nusuk-codes"


def parser():
    p = argparse.ArgumentParser(description=__doc__)
    actions = p.add_subparsers(dest="action", required=True)
    bootstrap = actions.add_parser("bootstrap")
    bootstrap.add_argument("--expected-total", type=int, required=True)
    bootstrap.add_argument("--output", type=Path, required=True)
    bootstrap.add_argument("--quota-headroom", type=Path)
    adopt = actions.add_parser("adopt")
    adopt.add_argument("--input", type=Path, required=True)
    adopt.add_argument("--total", type=int, required=True)
    for command in (
        bootstrap,
        adopt,
        actions.add_parser("accept"),
        actions.add_parser("invalidate"),
    ):
        command.add_argument("--confirm", default="")
        command.add_argument("--confirm-owner-exclusive", action="store_true")
    return p


def run(args, root=ROOT, factory=connect, check_live=verify_live):
    with update_lock(root):
        manifest = read_pair(root / "public/data")[0]
        sha = manifest["snapshotSha256"]
        if args.action == "bootstrap":
            config = json.loads((root / "admin/config.json").read_text())
            if (
                not manifest["codeCount"]
                <= args.expected_total
                <= config["maxExportRecords"]
            ):
                raise UpdateStopped("Invalid expected bootstrap count")
            token = f"SCAN APPEND {SEASON} {args.expected_total} {sha}"
            estimate = dict(
                documentReadsExpected=args.expected_total,
                documentReadCap=args.expected_total + 1,
            )
        elif args.action == "adopt":
            token = f"TRUST APPEND {SEASON} {args.total} {sha}"
            estimate = dict(documentReadsExpected=0)
        elif args.action == "accept":
            token = f"ACCEPT APPEND {SEASON} {sha}"
            estimate = dict(documentReadsExpected=0)
        else:
            token = f"INVALIDATE APPEND {SEASON}"
            estimate = dict(documentReadsExpected=0)
        print(
            json.dumps(
                dict(
                    action=args.action, confirmation=token, documentWrites=0, **estimate
                ),
                indent=2,
            ),
            flush=True,
        )
        if not args.confirm:
            return 0
        if args.confirm != token or not args.confirm_owner_exclusive:
            raise UpdateStopped(
                "Exact confirmation and --confirm-owner-exclusive are required"
            )
        if args.action == "bootstrap":
            state = append_only.read_state(root)
            if state and state.get("pending") and not state.get("invalidated"):
                raise UpdateStopped(
                    "Resolve or explicitly invalidate the pending append before scanning"
                )
            output = append_only.private_path(root, args.output)
            if output.exists():
                raise UpdateStopped("Choose a new private bootstrap output directory")
            quota = quota_attestation(args.quota_headroom)
            if quota["readsRemaining"] < math.ceil(estimate["documentReadCap"] * 1.2):
                raise UpdateStopped(
                    "Insufficient bootstrap read headroom including 20% margin"
                )
            check_live(manifest)
            rows = factory(PROJECT, True, False, config).list(
                SEASON, args.expected_total
            )
            if len(rows) != args.expected_total:
                raise UpdateStopped(
                    "Bootstrap total differs from the separately approved estimate"
                )
            staged = stage(
                [record for record in rows if record["status"] == "published"], output
            )
            if staged != manifest:
                raise UpdateStopped(
                    "Firestore projection differs from the live baseline; reconcile before adoption"
                )
            append_only.adopt(root, output, len(rows), PROJECT, check_live)
        elif args.action == "adopt":
            append_only.adopt(root, args.input, args.total, PROJECT, check_live)
        elif args.action == "accept":
            append_only.accept(root, PROJECT, check_live)
        else:
            append_only.invalidate(root, allow_pending=True)
        print(json.dumps(dict(action=args.action, status="completed"), indent=2))
    return 0


def main():
    try:
        return run(parser().parse_args())
    except (Exception, KeyboardInterrupt) as error:
        print(
            str(error)
            if isinstance(error, UpdateStopped)
            else f"Baseline operation stopped ({type(error).__name__})",
            file=sys.stderr,
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
