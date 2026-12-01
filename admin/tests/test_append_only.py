import io
import json
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import Mock, patch

from admin import append_baseline, append_only, cli
from admin.incremental import UpdateStopped
from admin.model import SEASON, code_id
from admin.publishing import read_pair, stage
from admin.tests.test_incremental import QuickMemoryStore
from admin.tests.test_pipeline import DATE, record
from admin.update import parser, run, update_lock

PROJECT = "demo-nusuk-codes"


class AppendWorkspace:
    def __init__(self, root, records, total=None):
        self.root = root
        (root / "admin").mkdir()
        (root / "admin/config.json").write_text(
            json.dumps(
                dict(
                    projectId="nusuk-codes",
                    season=SEASON,
                    updatesEnabled=False,
                    quickImportEnabled=True,
                    maxImportCodes=250,
                    maxExportRecords=15000,
                )
            )
        )
        self.live = stage(records, root / "public/data")
        private = self.copy_private_baseline()
        append_only.adopt(
            root,
            private,
            len(records) if total is None else total,
            PROJECT,
            self.check_live,
        )

    def copy_private_baseline(self):
        from shutil import copytree

        private = self.root / ".admin-work/bootstrap"
        copytree(self.root / "public/data", private)
        (self.root / "public/data/publication.json").unlink()
        return private

    def check_live(self, expected):
        if self.live != expected:
            raise UpdateStopped("Simulated CDN differs from reviewed release")

    def accept(self):
        append_only.accept(self.root, PROJECT, self.check_live)

    def deploy_fixture(self):
        self.live = read_pair(self.root / "public/data")[0]
        self.accept()

    def input(self, codes, more=""):
        source = self.root / "batch.csv"
        source.write_text(
            "code,source_url\n"
            + "".join(
                f"{code},https://www.instagram.com/p/TestPost/\n" for code in codes
            )
            + more
        )
        return source

    def invoke(self, path, factory, *options, apply=False, expected=0):
        args = parser().parse_args(
            [
                "--append-only",
                "--season-status",
                "archived",
                "--confirm-owner-exclusive",
                "--file",
                str(path),
                "--observed-at",
                DATE,
                "--actor",
                "owner",
                *options,
            ]
        )
        with redirect_stdout(io.StringIO()):
            assert run(args, self.root, factory=factory) == expected
        paths = list(
            (self.root / ".admin-work/quick-import").glob("*/attempt-*/plan.json")
        )
        latest = max(paths, key=lambda p: p.stat().st_mtime_ns)
        plan = json.loads(latest.read_text())
        if apply:
            args.apply, args.confirm = True, plan["confirmation"]
            with redirect_stdout(io.StringIO()):
                assert run(args, self.root, factory=factory) == 0
        return plan


class AppendOnlyTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        records = [record("NG-BaSe0001"), record("NG-bAsE0002")]
        self.fixture = AppendWorkspace(self.root, records)
        self.store = QuickMemoryStore(records)
        adapter = patch(
            "admin.update.IncrementalStore", side_effect=lambda store: store
        )
        adapter.start()
        self.addCleanup(adapter.stop)

    def invoke(self, *args, **kwargs):
        return self.fixture.invoke(args[0], lambda *_: self.store, *args[1:], **kwargs)

    def test_successive_archived_imports_match_full_rebuild_and_replay(self):
        first = self.fixture.input(
            ["NG-AbCd0123"], "NG-AbCd0123,https://www.instagram.com/p/Another/\n"
        )
        plan = self.invoke(first, apply=True)
        self.assertIn("ARCHIVED", plan["confirmation"])
        self.assertEqual(plan["estimatedOperations"]["writes"], 4)
        self.assertEqual(len(self.store.sources[code_id(SEASON, "NG-AbCd0123")]), 2)
        with self.assertRaisesRegex(UpdateStopped, "CDN differs"):
            self.fixture.accept()
        self.assertEqual(append_only.read_state(self.root)["total"], 2)
        self.fixture.deploy_fixture()
        replay = self.invoke(first, apply=True)
        self.assertEqual(replay["estimatedOperations"]["writes"], 0)
        second = self.fixture.input(["NG-EfGh0456"])
        self.invoke(second, apply=True)
        self.fixture.deploy_fixture()
        full = self.root / "full"
        stage(list(self.store.records.values()), full)
        accepted = append_only.read_state(self.root)
        private = self.root / accepted["snapshot"]
        self.assertEqual(read_pair(private), read_pair(full))
        self.assertEqual(
            (private / "publication.json").read_bytes(),
            (full / "publication.json").read_bytes(),
        )
        self.assertEqual(self.store.published_queries, 0)
        self.assertEqual(self.store.batches, 2)
        self.assertEqual(accepted["total"], 4)

    def test_preflight_preserves_case_cross_season_and_source_only_checks(self):
        source = self.fixture.input(["NG-ZzZz0001", "NG-zzzz0001"])
        self.assertTrue(self.invoke(source, expected=1)["caseVariants"])
        item = record("NG-ZzZz0002")
        item.update(season="2026-02", id=code_id("2026-02", item["code"]))
        self.store.records[item["id"]] = item
        source = self.fixture.input([item["code"]])
        self.assertTrue(self.invoke(source, expected=1)["crossSeasonConflicts"])
        source = self.fixture.input(["NG-BaSe0001"])
        self.assertIn("sightings", self.invoke(source, expected=1)["appendBlocker"])
        self.assertEqual(self.store.batches, 0)

    def test_partial_commit_then_lost_reply_resumes_without_full_query(self):
        source = self.fixture.input([f"NG-Aa{i:06d}" for i in range(110)])
        self.store.fail_batch = 2
        with self.assertRaises(ConnectionError):
            self.invoke(source, apply=True)
        self.assertEqual(len(self.store.records), 85)
        self.assertEqual(read_pair(self.root / "public/data")[0], self.fixture.live)
        self.store.fail_batch, self.store.lost_response = 3, True
        with self.assertRaises(TimeoutError):
            self.invoke(source, "--resume-append", apply=True)
        self.assertEqual(len(self.store.records), 112)
        recovered = self.invoke(source, "--resume-append", apply=True)
        self.assertEqual(recovered["estimatedOperations"]["writes"], 0)
        self.assertEqual(self.store.batches, 3)
        self.assertEqual(self.store.published_queries, 0)
        self.fixture.deploy_fixture()
        self.assertEqual(append_only.read_state(self.root)["total"], 112)
        self.assertEqual(len(self.store.audits), 110)

    def test_resume_detects_changed_committed_source_metadata(self):
        source = self.fixture.input(["NG-AbCd0123"])
        self.store.fail_batch, self.store.lost_response = 1, True
        with self.assertRaises(TimeoutError):
            self.invoke(source, apply=True)
        next(iter(self.store.source_documents.values()))["recordedBy"] = "other"
        self.assertIn(
            "Committed source records",
            self.invoke(source, "--resume-append", expected=1)["appendBlocker"],
        )

    def test_count_drift_and_invalidated_baseline_stop_without_fallback(self):
        new = record("NG-NewOtHer")
        self.store.records[new["id"]] = new
        source = self.fixture.input(["NG-AbCd0123"])
        self.assertIn("drifted", self.invoke(source, expected=1)["appendBlocker"])
        self.assertTrue(append_only.read_state(self.root)["invalidated"])
        with self.assertRaisesRegex(UpdateStopped, "No trusted"):
            self.invoke(source)
        self.assertEqual(self.store.published_queries, 0)
        self.assertEqual(self.store.batches, 0)

    def test_baseline_inventory_fingerprint_detects_same_count_edit(self):
        state = append_only.read_state(self.root)
        inventory = self.root / state["snapshot"] / "publication.json"
        rows = json.loads(inventory.read_text())
        rows["records"][0]["revision"] += 1
        inventory.write_text(json.dumps(rows))
        with self.assertRaisesRegex(UpdateStopped, "drifted"):
            self.invoke(self.fixture.input(["NG-AbCd0123"]))
        self.assertEqual(self.store.batches, 0)

    def test_failed_staging_can_resume_and_failed_deployment_blocks_acceptance(self):
        source = self.fixture.input(["NG-AbCd0123"])
        with patch("admin.incremental.stage", side_effect=OSError("disk")):
            with self.assertRaises(OSError):
                self.invoke(source, apply=True)
        self.assertEqual(read_pair(self.root / "public/data")[0], self.fixture.live)
        self.invoke(source, "--resume-append", apply=True)
        with self.assertRaisesRegex(UpdateStopped, "CDN differs"):
            self.fixture.accept()
        self.fixture.deploy_fixture()
        self.assertEqual(self.store.batches, 1)

    def test_pending_release_blocks_rollback_then_rollback_invalidates_baseline(self):
        source = self.fixture.input(["NG-AbCd0123"])
        self.invoke(source, apply=True)
        manifest = read_pair(self.root / "public/data")[0]
        archived = next((self.root / "snapshots/history").glob("*.manifest.json"))
        args = cli.parser().parse_args(
            [
                "rollback",
                "--input",
                str(archived),
                "--config",
                str(self.root / "admin/config.json"),
                "--expect-current",
                manifest["snapshotSha256"],
                "--confirm",
                f"ROLLBACK {self.fixture.live['snapshotSha256']}",
            ]
        )
        with patch("admin.cli.ROOT", self.root):
            with self.assertRaisesRegex(UpdateStopped, "pending append"):
                cli.run(args)
            self.fixture.deploy_fixture()
            result, failed = cli.run(args)
        self.assertFalse(failed)
        self.assertEqual(result["removed"], 1)
        self.assertTrue(append_only.read_state(self.root)["invalidated"])
        self.assertEqual(len(self.store.records), 3)
        with self.assertRaisesRegex(UpdateStopped, "No trusted"):
            self.invoke(source)

    def test_full_rebuild_remains_default_and_uses_separate_confirmation(self):
        source = self.fixture.input(["NG-AbCd0123"])
        args = parser().parse_args(["--file", str(source), "--actor", "owner"])
        with redirect_stdout(io.StringIO()):
            self.assertEqual(run(args, self.root, factory=lambda *_: self.store), 0)
        report = next(
            (self.root / ".admin-work/quick-import").glob("*/attempt-*/plan.json")
        )
        plan = json.loads(report.read_text())
        self.assertTrue(plan["confirmation"].startswith("UPDATE "))
        self.assertEqual(self.store.published_queries, 0)
        args = parser().parse_args(
            [
                "--full-rebuild",
                "--apply",
                "--file",
                str(source),
                "--actor",
                "owner",
                "--confirm",
                plan["confirmation"],
            ]
        )
        with redirect_stdout(io.StringIO()):
            self.assertEqual(run(args, self.root, factory=lambda *_: self.store), 0)
        self.assertTrue(append_only.read_state(self.root)["invalidated"])
        self.assertEqual(self.store.published_queries, 1)

    def test_second_local_command_cannot_acquire_same_checkout_lock(self):
        source = self.fixture.input(["NG-AbCd0123"])
        with update_lock(self.root):
            with self.assertRaises(FileExistsError):
                self.invoke(source)
        self.assertEqual(self.store.batches, 0)

    def test_offline_budget_and_bootstrap_preview_never_connect(self):
        source = self.fixture.input(["NG-AbCd0123"])
        connect = Mock(side_effect=AssertionError("unexpected connection"))
        args = parser().parse_args(
            ["--append-only", "--estimate", "--file", str(source)]
        )
        output = io.StringIO()
        with redirect_stdout(output):
            self.assertEqual(run(args, self.root, factory=connect), 0)
        self.assertEqual(
            json.loads(output.getvalue())["offlineEstimate"][
                "expectedFullPublishedQueries"
            ],
            0,
        )
        args = append_baseline.parser().parse_args(
            [
                "bootstrap",
                "--expected-total",
                "2",
                "--output",
                str(self.root / ".admin-work/second"),
            ]
        )
        output = io.StringIO()
        with redirect_stdout(output):
            self.assertEqual(
                append_baseline.run(
                    args, self.root, factory=connect, check_live=connect
                ),
                0,
            )
        self.assertEqual(json.loads(output.getvalue())["documentReadCap"], 3)
        connect.assert_not_called()
