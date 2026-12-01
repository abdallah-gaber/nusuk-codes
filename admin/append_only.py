"""Private baseline and recovery state for a single-owner append-only release."""

import json
import math
from pathlib import Path
from uuid import uuid4

from .check_cdn import LiveManifestMismatch
from .incremental import (
    UpdateStopped,
    new_record,
    save,
    source_path,
    source_record,
    write_groups,
)
from .model import MAX_PUBLICATION_RECORDS, SEASON, canonical, digest
from .publishing import read_pair, validate_inventory


def fingerprint(value):
    return digest(canonical(value))


def state_path(root):
    return root / ".admin-work/append-only.json"


def read_state(root):
    path = state_path(root)
    return json.loads(path.read_text()) if path.exists() else None


def private_path(root, path):
    target = Path(path).resolve()
    private = (root / ".admin-work").resolve()
    if target == private or not target.is_relative_to(private):
        raise UpdateStopped(
            "Append evidence must be inside the private .admin-work directory"
        )
    return target


def resolve_ref(root, ref):
    return private_path(root, root / ref)


def reference(root, path):
    return str(private_path(root, path).relative_to(root.resolve()))


def load_pair(folder):
    manifest, _, data = read_pair(folder)
    return manifest, data, validate_inventory(folder, manifest, data)


def adopt(root, snapshot, total, project, check_live, *, accept_pending=False):
    snapshot = private_path(root, snapshot)
    manifest, _, inventory = load_pair(snapshot)
    if (
        type(total) is not int
        or not manifest["codeCount"] <= total <= MAX_PUBLICATION_RECORDS
    ):
        raise UpdateStopped("Invalid reconciled season total")
    if read_pair(root / "public/data")[0] != manifest:
        raise UpdateStopped("Private baseline differs from the checkout manifest")
    state = read_state(root)
    if (
        state
        and state.get("pending")
        and not state.get("invalidated")
        and not accept_pending
    ):
        raise UpdateStopped(
            "Resolve the pending append release before adopting another baseline"
        )
    try:
        check_live(manifest)
    except LiveManifestMismatch as error:
        raise UpdateStopped(str(error)) from error
    save(
        state_path(root),
        dict(
            project=project,
            season=SEASON,
            snapshot=reference(root, snapshot),
            manifestHash=fingerprint(manifest),
            inventoryHash=fingerprint(inventory),
            total=total,
        ),
    )


def invalidate(root, *, allow_pending=False):
    state = read_state(root)
    if not state or state.get("invalidated"):
        return
    if state.get("pending") and not allow_pending:
        raise UpdateStopped(
            "Resolve the pending append release or explicitly invalidate its baseline"
        )
    save(state_path(root), dict(state, invalidated=True))


def open_baseline(root, current, project, resume, check_live):
    state = read_state(root)
    if (
        not state
        or state.get("invalidated")
        or state.get("project") != project
        or state.get("season") != SEASON
    ):
        raise UpdateStopped("No trusted append baseline for this project and season")
    baseline = load_pair(resolve_ref(root, state["snapshot"]))
    manifest, _, inventory = baseline
    if (
        manifest != current
        or fingerprint(manifest) != state["manifestHash"]
        or fingerprint(inventory) != state["inventoryHash"]
    ):
        if not state.get("pending"):
            invalidate(root)
        raise UpdateStopped("Append baseline or checkout drifted; stop and reconcile")
    if bool(state.get("pending")) != resume:
        raise UpdateStopped(
            "A pending append requires --resume-append, release acceptance, or explicit invalidation"
            if state.get("pending")
            else "No pending append to resume"
        )
    try:
        check_live(manifest)
    except LiveManifestMismatch as error:
        if not state.get("pending"):
            invalidate(root)
        raise UpdateStopped(str(error)) from error
    return state, baseline


def read_pending(root, state):
    pending = state["pending"]
    attempt = resolve_ref(root, pending["attempt"])
    saved = json.loads((attempt / "append-checkpoint.json").read_text())
    if fingerprint(saved) != pending["checkpointHash"]:
        raise UpdateStopped("Append checkpoint changed; stop and reconcile")
    return attempt, saved


def qualify_plan(plan, candidates, old, state, baseline, season_status, saved=None):
    """Keep the normal live preflight, and narrow its allowed effects to this delta."""
    manifest = baseline[0]
    base_codes = {entry["code"] for entry in baseline[1]["codes"]}
    base_folded = {code.lower() for code in base_codes}
    base_ids = {row["id"]: row["revision"] for row in baseline[2]["records"]}
    existing = {identity: row for identity, row in old.items() if row is not None}
    reason = None
    if saved:
        if (
            saved["inputSha256"] != plan["inputSha256"]
            or saved["seasonStatus"] != season_status
        ):
            raise UpdateStopped(
                "Resume requires the same input bytes and season status"
            )
        expected = {row["id"]: row for group in saved["groups"] for row, _ in group}
        whole_batches = all(
            len({row["id"] in existing for row, _ in group}) == 1
            for group in saved["groups"]
        )
        if (
            set(expected) != set(old)
            or not whole_batches
            or any(expected[identity] != row for identity, row in existing.items())
        ):
            reason = "Touched records differ from the approved atomic batches; reconcile before retry"
        input_hash = saved["inputSha256"]
        sources = {
            source_path(row["id"], source): fingerprint(
                source_record(
                    source, input_hash, saved["actor"], input_hash, row["createdAt"]
                )
            )
            for group in saved["groups"]
            for row, evidence in group
            if row["id"] in existing
            for source in evidence
        }
        if sources != {
            row["path"]: row["recordSha256"] for row in plan["sourceCheckpoint"]
        }:
            reason = (
                "Committed source records differ from the approved append checkpoint"
            )
        already_created = len(existing)
    else:
        already_created = 0
        if existing and (
            plan["new"]
            or any(
                row["status"] != "published"
                or row["code"] not in base_codes
                or base_ids.get(row["id"]) != row["revision"]
                for row in existing.values()
            )
        ):
            reason = "Append-only requires all-new codes or an already-published replay"
    if plan["additionalSourceRecords"]:
        reason = "Append-only cannot add sightings to existing code documents"
    count_drift = (
        plan["expectedFinalCount"] - plan["new"] != state["total"] + already_created
        or plan["expectedPublishedCount"] - plan["new"]
        != manifest["codeCount"] + already_created
    )
    if count_drift:
        reason = "Firestore counts drifted from the append baseline and known committed batches"
    if (
        not saved
        and plan["new"]
        and any(
            old[candidate["id"]] is None and candidate["code"].lower() in base_folded
            for candidate in candidates
        )
    ):
        reason = "A proposed addition overlaps a code or case variant in the baseline"

    preflight = plan["operationBreakdown"]["dryRunReads"]
    work = bool(saved or plan["new"])
    verify = len(old) if work else 0
    final_count = max(1, math.ceil(plan["expectedFinalCount"] / 1000)) if work else 0
    reads = preflight + verify + final_count
    writes = plan["estimatedOperations"]["writes"] - plan["additionalSourceRecords"]
    plan["operationBreakdown"].update(
        touchedVerificationReads=verify,
        finalCountReadUnits=final_count,
        fullPublishedQueries=0,
        fullPublishedDocumentReads=0,
        applyReads=reads,
        applyWrites=writes,
        recovery=bool(saved),
    )
    plan["estimatedOperations"] = dict(
        reads=reads,
        writes=writes,
        requiredReadHeadroom=math.ceil(reads * 1.2),
        requiredWriteHeadroom=math.ceil(writes * 1.2),
    )
    plan.update(
        publicationMode="append-only",
        appendAdditions=len(old) if saved else plan["new"],
        seasonStatus=season_status,
        snapshotRequired=work,
        appendBlocker=reason,
        blocked=plan["blocked"] or bool(reason),
        baselineManifestHash=state["manifestHash"],
        baselineInventoryHash=state["inventoryHash"],
    )
    if saved:
        plan["recoveryCheckpointHash"] = state["pending"]["checkpointHash"]
    plan["planId"] = fingerprint(
        {
            key: value
            for key, value in plan.items()
            if key not in {"planId", "confirmation"}
        }
    )
    verb = "RESUME APPEND" if saved else "APPEND"
    plan["confirmation"] = f"{verb} {SEASON} {season_status.upper()} {plan['planId']}"
    return count_drift


def offline_estimate(candidates, total, published, cap):
    count = len(candidates)
    evidence = sum(len(candidate["sources"]) for candidate in candidates)
    queries = math.ceil(count / 30) + math.ceil(
        len({candidate["code"].lower() for candidate in candidates}) / 30
    )
    aggregation = max(1, math.ceil(total / 1000)) + max(1, math.ceil(published / 1000))
    dry_reads = count + queries + aggregation
    return dict(
        assumesAllNew=True,
        expectedPrimaryLookups=count,
        expectedConflictReadUnits=queries,
        expectedPreflightCountReadUnits=aggregation,
        expectedDryRunReadUnits=dry_reads,
        conservativePreflightBudget=count
        + queries * 101
        + evidence
        + 2 * math.ceil(cap / 1000),
        expectedTouchedVerificationReads=count,
        expectedFinalCountReadUnits=max(1, math.ceil((total + count) / 1000)),
        expectedApplyReadUnits=dry_reads
        + count
        + max(1, math.ceil((total + count) / 1000)),
        expectedApplyWrites=2 * count + evidence,
        expectedFullPublishedQueries=0,
        releaseFirestoreReads=0,
        releaseFirestoreWrites=0,
    )


def prepare_attempt(
    root, output, state, baseline, plan, candidates, old, actor, at, saved
):
    if not plan["snapshotRequired"]:
        return {"remaining": []}
    if saved is None:
        groups = list(
            write_groups(
                (
                    new_record(c, plan["inputSha256"], actor, at, plan["planId"]),
                    c["sources"],
                )
                for c in candidates
            )
        )
        saved = dict(
            inputSha256=plan["inputSha256"],
            seasonStatus=plan["seasonStatus"],
            actor=actor,
            groups=groups,
        )
        save(output / "append-checkpoint.json", saved)
        save(
            state_path(root),
            dict(
                state,
                pending=dict(
                    attempt=reference(root, output), checkpointHash=fingerprint(saved)
                ),
            ),
        )
    elif actor != saved["actor"]:
        raise UpdateStopped("Resume requires the original administrative actor")
    groups = [group for group in saved["groups"] if old[group[0][0]["id"]] is None]
    snapshot = output / f"snapshot-{uuid4().hex}"
    return dict(
        baseline=baseline,
        groups=groups,
        remaining=[item for group in groups for item in group],
        snapshot=snapshot,
        snapshotRef=reference(root, snapshot),
        ready=output / "append-ready.json",
    )


def accept(root, project, check_live):
    state = read_state(root)
    if (
        not state
        or state.get("invalidated")
        or state.get("project") != project
        or not state.get("pending")
    ):
        raise UpdateStopped("No valid pending append release to accept")
    attempt, _ = read_pending(root, state)
    ready_path = attempt / "append-ready.json"
    if not ready_path.exists():
        raise UpdateStopped(
            "No verified append snapshot yet; resume the pending import"
        )
    ready = json.loads(ready_path.read_text())
    snapshot = resolve_ref(root, ready["snapshot"])
    manifest, _, inventory = load_pair(snapshot)
    if (
        manifest != ready["manifest"]
        or fingerprint(inventory) != ready["inventoryHash"]
    ):
        raise UpdateStopped(
            "Verified append snapshot changed; reconcile before acceptance"
        )
    adopt(root, snapshot, ready["total"], project, check_live, accept_pending=True)
