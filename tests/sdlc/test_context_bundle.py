import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parents[2] / "scripts/sdlc"
sys.path.insert(0, str(SCRIPT_DIR))
from build_context import collect_context


class ContextBundleTests(unittest.TestCase):
    def test_includes_only_explicit_paths_and_source_hash(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "wanted.py").write_text("print('ok')\n", encoding="utf-8")
            (root / "unrelated.py").write_text("secretly irrelevant\n", encoding="utf-8")
            packet = collect_context(root, ["wanted.py"])
            self.assertEqual([item["path"] for item in packet["files"]], ["wanted.py"])
            self.assertEqual(packet["files"][0]["content"], "print('ok')\n")
            self.assertEqual(len(packet["files"][0]["sha256"]), 64)

    def test_enforces_total_content_budget(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "large.txt").write_text("a" * 100, encoding="utf-8")
            packet = collect_context(root, ["large.txt"], max_bytes=12)
            self.assertEqual(packet["included_content_bytes"], 12)
            self.assertTrue(packet["files"][0]["truncated"])

    def test_rejects_parent_traversal(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                collect_context(Path(tmp), ["../outside.txt"])

    def test_skips_sensitive_and_binary_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / ".env").write_text("TOKEN=do-not-load", encoding="utf-8")
            (root / ".env.local").write_text("TOKEN=do-not-load", encoding="utf-8")
            (root / "image.bin").write_bytes(b"\x00\x01")
            packet = collect_context(root, [".env", ".env.local", "image.bin"])
            self.assertEqual(packet["files"], [])
            self.assertEqual({item["reason"] for item in packet["skipped"]},
                             {"sensitive_path", "binary"})


if __name__ == "__main__":
    unittest.main()
