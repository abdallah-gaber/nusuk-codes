"""Pure incremental planning and fail-stop execution, reusable with the emulator."""

import math
from collections import Counter

from .model import (
    COMMUNITY_POLICY,
    MAX_PUBLICATION_RECORDS,
    SEASON,
    VERIFICATION,
    canonical,
    code_id,
    digest,
    validate_record,
)
from .publishing import (
    atomic_write,
    read_pair,
    replace_manifest,
    stage,
    validate_inventory,
)


class UpdateStopped(ValueError):
    """Safe operator-facing reason, never a raw SDK exception."""


MAX_INCOMING = 2000


def save(path, value):
    atomic_write(path, (canonical(value) + "\n").encode())


def summarize(plan):
    summary = {
        k: plan[k]
        for k in [
            "inputSha256",
            "season",
            "new",
            "existing",
            "existingStatuses",
            "additionalSourceRecords",
            "existingSourceRecords",
            "invalid",
            "crossSeasonConflicts",
            "caseVariants",
            "duplicates",
            "expectedFinalCount",
            "expectedPublishedCount",
            "snapshotRequired",
            "estimatedOperations",
            "blocked",
            "confirmation",
        ]
    }
    for key in (
        "publicationMode",
        "operationBreakdown",
        "appendBlocker",
        "appendAdditions",
    ):
        if key in plan:
            summary[key] = plan[key]
    return summary


def source_path(identity, evidence):
    return f"codes/{identity}/sources/{digest(canonical(evidence))}"


def source_record(evidence, batch_id, actor, input_hash, recorded_at):
    return dict(
        **evidence,
        importBatch=batch_id,
        inputSha256=input_hash,
        recordedBy=actor,
        recordedAt=recorded_at,
    )


def existing_sightings(candidates, old):
    return {
        source_path(c["id"], evidence): evidence
        for c in candidates
        if old[c["id"]] is not None
        for evidence in c["sources"]
    }


def plan_update(
    store, candidates, csv_report, current, observed_at, cap, *, append=False
):
    old = store.get_many([c["id"] for c in candidates])
    matches, lookup_reads = store.conflicts(candidates)
    total, published = store.count(SEASON), store.count(SEASON, published=True)
    if not 0 <= published <= total <= cap:
        raise UpdateStopped(
            "Unexpected database count/cap; use emergency reconciliation"
        )
    by_code = {c["code"]: c for c in candidates}
    folded = {c["code"].lower() for c in candidates}
    cross, variants, legacy = [], list(csv_report["caseVariants"]), []
    for row in matches:
        code = row["code"]
        if code in by_code:
            if row["season"] != SEASON:
                cross.append(row["id"])
            elif row["id"] != code_id(SEASON, code):
                legacy.append(row["id"])
            elif old.get(row["id"]) is None:
                raise UpdateStopped(
                    "Record appeared during lookup; re-plan before applying"
                )
        elif row["season"] == SEASON and code.lower() in folded:
            variants.append([code])
    for row in old.values():
        if row:
            validate_record(row)
            if type(row.get("revision")) is not int or row["revision"] < 0:
                raise UpdateStopped("Invalid existing revision")
    new = [c for c in candidates if old[c["id"]] is None]
    existing = [r for r in old.values() if r is not None]
    sightings = existing_sightings(candidates, old)
    source_state = store.get_sources(sorted(sightings))
    if set(source_state) != set(sightings):
        raise UpdateStopped("Incomplete source-sighting lookup")
    for path, evidence in sightings.items():
        saved = source_state[path]
        if saved is not None and any(saved.get(k) != v for k, v in evidence.items()):
            raise UpdateStopped(
                "Existing source ID/evidence mismatch; never overwrite provenance"
            )
    additional = [path for path, saved in source_state.items() if saved is None]
    source_parents = {path.split("/")[1] for path in additional}
    wrong_season_rows = [
        r for r in csv_report["invalid"] if "different season" in r["reason"]
    ]
    invalid = len(csv_report["invalid"]) - len(wrong_season_rows)
    writes = sum(2 + len(c["sources"]) for c in new) + len(additional)
    # Count aggregations charge per 1000 index entries (minimum one). Include
    # preflight, one touched-record verification, one post-count and one snapshot.
    snapshot_required = bool(new) or published != current["codeCount"]
    preflight_reads = (
        len(candidates)
        + lookup_reads
        + max(1, math.ceil(total / 1000))
        + max(1, math.ceil(published / 1000))
        + len(sightings)
    )
    reads = (
        preflight_reads
        + (
            len(candidates) + max(1, math.ceil((total + len(new)) / 1000))
            if snapshot_required or additional
            else 0
        )
        + (max(1, published + len(new)) if snapshot_required else 0)
    )
    reads += len(source_parents) + len(additional)
    checkpoint = [
        dict(
            id=i,
            exists=r is not None,
            revision=r["revision"] if r else None,
            status=r["status"] if r else None,
            recordSha256=digest(canonical(r)) if r else None,
        )
        for i, r in sorted(old.items())
    ]
    plan = dict(
        schemaVersion=1,
        season=SEASON,
        inputSha256=csv_report["inputSha256"],
        observedAt=observed_at,
        currentSnapshotSha256=current["snapshotSha256"],
        new=len(new),
        existing=len(existing),
        existingStatuses=dict(Counter(r["status"] for r in existing)),
        additionalSourceRecords=len(additional),
        existingSourceRecords=len(sightings) - len(additional),
        sourceCheckpoint=[
            dict(
                path=path,
                exists=saved is not None,
                recordSha256=digest(canonical(saved)) if saved is not None else None,
            )
            for path, saved in sorted(source_state.items())
        ],
        invalid=invalid,
        invalidSamples=csv_report["invalid"][:5],
        crossSeasonConflicts=len(cross) + len(wrong_season_rows),
        crossSeasonIds=sorted(cross),
        caseVariants=len(variants),
        caseVariantSamples=variants[:5],
        legacyIds=sorted(legacy),
        duplicates=csv_report["duplicates"],
        expectedFinalCount=total + len(new),
        expectedPublishedCount=published + len(new),
        snapshotRequired=snapshot_required,
        checkpoint=checkpoint,
        estimatedOperations=dict(
            reads=reads,
            writes=writes,
            requiredReadHeadroom=math.ceil(reads * 1.2),
            requiredWriteHeadroom=math.ceil(writes * 1.2),
        ),
        blocked=bool(
            invalid
            or cross
            or wrong_season_rows
            or variants
            or legacy
            or not candidates
            or len(candidates) > MAX_INCOMING
            or total + len(new) > cap
        ),
    )
    if append:
        plan["operationBreakdown"] = dict(
            dryRunReads=preflight_reads,
            primaryLookups=len(candidates),
            conflictQueries=lookup_reads,
            sourceLookups=len(sightings),
            preflightCountReadUnits=preflight_reads
            - len(candidates)
            - lookup_reads
            - len(sightings),
            releaseFirestoreReads=0,
            releaseFirestoreWrites=0,
        )
    plan["planId"] = digest(canonical(plan))
    plan["confirmation"] = f"UPDATE {SEASON} {plan['planId']}"
    return plan, old


def new_record(candidate, input_hash, actor, applied_at, approval_plan_id=None):
    plan_id = approval_plan_id or digest("quick-display\0" + input_hash)
    return dict(
        id=candidate["id"],
        code=candidate["code"],
        season=SEASON,
        **candidate["sources"][0],
        status="published",
        verification=VERIFICATION,
        redemptionVerified=False,
        importBatch=input_hash,
        inputSha256=input_hash,
        createdAt=applied_at,
        createdBy=actor,
        normalizedLookup=candidate["code"].lower(),
        revision=1,
        publicationPolicy=COMMUNITY_POLICY,
        syntaxChecked=True,
        seasonAttributed=True,
        sourceReviewed=False,
        seasonReviewed=False,
        reviewedAt=applied_at,
        reviewedBy=actor,
        reviewPlanId=plan_id,
        reviewNote="Owner-approved routine community display policy; redemption and independent source/season verification remain unverified.",
    )


def write_groups(items):
    group, cost = [], 0
    for item in items:
        item_cost = 2 + len(item[1])
        if group and cost + item_cost > 250:
            yield group
            group, cost = [], 0
        group.append(item)
        cost += item_cost
    if group:
        yield group


def execute_update(
    store,
    candidates,
    plan,
    old,
    root,
    output,
    actor,
    applied_at,
    *,
    capacity,
    append=None,
):
    if type(capacity) is not int or not 1 <= capacity <= MAX_PUBLICATION_RECORDS:
        raise UpdateStopped("Invalid publication capacity")
    if (
        plan["expectedFinalCount"] > capacity
        or plan["expectedPublishedCount"] > capacity
    ):
        raise UpdateStopped("Approved totals exceed configured publication capacity")
    if plan["blocked"]:
        raise UpdateStopped("Blocked plan cannot be applied")
    # Persist before the first write, not after it. No full evidence backup here.
    save(
        output / "checkpoint.json",
        dict(
            planId=plan["planId"],
            affected=plan["checkpoint"],
            sources=plan["sourceCheckpoint"],
        ),
    )
    items = (
        append["remaining"]
        if append
        else [
            (
                new_record(c, plan["inputSha256"], actor, applied_at, plan["planId"]),
                c["sources"],
            )
            for c in candidates
            if old[c["id"]] is None
        ]
    )
    expected = dict(old) | {r["id"]: r for r, _ in items}
    sightings = existing_sightings(candidates, old)
    source_items = [
        (
            row["path"],
            source_record(
                sightings[row["path"]],
                plan["inputSha256"],
                actor,
                plan["inputSha256"],
                applied_at,
            ),
        )
        for row in plan["sourceCheckpoint"]
        if not row["exists"] and append is None
    ]
    result = dict(
        planId=plan["planId"],
        status="importing",
        confirmedCreated=0,
        confirmedSourceCreates=0,
        completedBatches=0,
        uncertainBatchIds=[],
        uncertainSourcePaths=[],
        deployed=False,
    )
    save(output / "result.json", result)
    try:
        if not plan["snapshotRequired"] and not source_items:
            current, _, _ = read_pair(root / "public/data")
            if current["snapshotSha256"] != plan["currentSnapshotSha256"]:
                raise UpdateStopped("Local manifest changed during no-op planning")
            result.update(
                status="no-changes",
                codeCount=current["codeCount"],
                snapshotSha256=current["snapshotSha256"],
            )
            if append:
                result["fullPublishedQueries"] = store.published_queries
            save(output / "result.json", result)
            return result
        groups = append["groups"] if append else write_groups(items)
        for group in groups:
            result["uncertainBatchIds"] = [r["id"] for r, _ in group]
            save(output / "result.json", result)
            store.create_batch(group, plan["inputSha256"], actor, plan["inputSha256"])
            result["confirmedCreated"] += len(group)
            result["completedBatches"] += 1
            result["uncertainBatchIds"] = []
            save(output / "result.json", result)
        if source_items:
            parents = sorted({path.split("/")[1] for path, _ in source_items})
            if store.get_many(parents) != {i: old[i] for i in parents}:
                raise UpdateStopped("Existing parent changed before source append")
            for offset in range(0, len(source_items), 250):
                group = source_items[offset : offset + 250]
                result.update(
                    status="adding-sources",
                    uncertainSourcePaths=[path for path, _ in group],
                )
                save(output / "result.json", result)
                store.create_sources(group)
                result["confirmedSourceCreates"] += len(group)
                result["completedBatches"] += 1
                result["uncertainSourcePaths"] = []
                save(output / "result.json", result)
            if store.get_sources([path for path, _ in source_items]) != dict(
                source_items
            ):
                raise UpdateStopped("Source records differ from confirmed append plan")
        result["status"] = "verifying"
        touched = store.get_many(sorted(expected))
        if touched != expected:
            raise UpdateStopped(
                "Touched records differ from approved checkpoint/creates"
            )
        if store.count(SEASON) != plan["expectedFinalCount"]:
            raise UpdateStopped("Unexpected final document count; CDN unchanged")
        if not plan["snapshotRequired"]:
            current, _, _ = read_pair(root / "public/data")
            if current["snapshotSha256"] != plan["currentSnapshotSha256"]:
                raise UpdateStopped("Local manifest changed during source-only import")
            result.update(
                status="sources-updated",
                codeCount=current["codeCount"],
                snapshotSha256=current["snapshotSha256"],
            )
            save(output / "result.json", result)
            return result
        records = (
            list(touched.values()) if append else store.published(SEASON, capacity)
        )
        existing_count = append["baseline"][0]["codeCount"] if append else 0
        if existing_count + len(records) != plan["expectedPublishedCount"]:
            raise UpdateStopped("Unexpected published count; CDN unchanged")
        snapshot = append["snapshot"] if append else output / "snapshot"
        manifest = stage(
            records, snapshot, baseline=append["baseline"] if append else None
        )
        _, raw, data = read_pair(snapshot)
        inventory = validate_inventory(snapshot, manifest, data)
        current, _, previous = read_pair(root / "public/data")
        if current["snapshotSha256"] != plan["currentSnapshotSha256"] or (
            append and current != append["baseline"][0]
        ):
            raise UpdateStopped("Local manifest changed during import")
        entries = {e["code"]: e for e in data["codes"]}
        if any(entries.get(e["code"]) != e for e in previous["codes"]):
            raise UpdateStopped(
                "Routine updates cannot remove/change CDN entries; use separate moderation publishing"
            )
        if append:
            if store.published_queries != 0:
                raise UpdateStopped("Append-only import issued a full published query")
            save(
                append["ready"],
                dict(
                    snapshot=append["snapshotRef"],
                    manifest=manifest,
                    inventoryHash=digest(canonical(inventory)),
                    total=plan["expectedFinalCount"],
                ),
            )
            result["fullPublishedQueries"] = store.published_queries
        result["status"] = "promoting-local"
        if manifest["snapshotSha256"] != current["snapshotSha256"]:
            result["promotion"] = replace_manifest(
                root,
                manifest,
                raw,
                current["snapshotSha256"],
                f"PUBLISH {manifest['snapshotSha256']}",
            )
        result.update(
            status="ready-for-pr",
            snapshotSha256=manifest["snapshotSha256"],
            codeCount=manifest["codeCount"],
        )
        save(output / "result.json", result)
        return result
    except BaseException as error:
        result.update(
            status="stopped-reconcile-before-retry", errorType=type(error).__name__
        )
        save(output / "result.json", result)
        raise
