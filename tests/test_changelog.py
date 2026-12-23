"""Unit tests for build/changelog.py full-text diff rendering."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "build"))
from changelog import paragraphs, render


class ChangelogParagraphsTests(unittest.TestCase):
    def test_appended_paragraph_preserves_preceding_unchanged_paragraphs(self):
        old = "First paragraph stays the same.\n\nSecond paragraph also stays."
        new = old + "\n\nThe later city of Moncton lies here."
        html_paras = render(paragraphs(old, new, "en"))
        self.assertEqual(
            html_paras,
            [
                "<p>First paragraph stays the same.</p>",
                "<p>Second paragraph also stays.</p>",
                "<p><ins>The later city of Moncton lies here.</ins></p>",
            ],
        )

    def test_inline_edit_preserves_other_paragraphs(self):
        old = "埃尔西特库克是一条河流。\n\n后来的沙洛城即位于此地。"
        new = "埃尔西特库克是一条河流。\n\n后来的夏洛特敦即位于此地。"
        html_paras = render(paragraphs(old, new, "zh"))
        self.assertEqual(len(html_paras), 2)
        self.assertEqual(html_paras[0], "<p>埃尔西特库克是一条河流。</p>")
        self.assertIn("<del>沙洛城</del>", html_paras[1])
        self.assertIn("<ins>夏洛特敦</ins>", html_paras[1])
        self.assertTrue(html_paras[1].startswith("<p>后来的"))
        self.assertTrue(html_paras[1].endswith("即位于此地。</p>"))

    def test_deleted_paragraph_preserves_surrounding_paragraphs(self):
        old = "Opening context.\n\nRemoved middle note.\n\nClosing context."
        new = "Opening context.\n\nClosing context."
        html_paras = render(paragraphs(old, new, "en"))
        self.assertEqual(
            html_paras,
            [
                "<p>Opening context.</p>",
                "<p><del>Removed middle note.</del></p>",
                "<p>Closing context.</p>",
            ],
        )

    def test_whitespace_only_paragraph_kept_when_another_paragraph_changes(self):
        old = "Alpha   beta.\n\nOld ending."
        new = "Alpha beta.\n\nNew ending."
        html_paras = render(paragraphs(old, new, "en"))
        self.assertEqual(len(html_paras), 2)
        self.assertEqual(html_paras[0], "<p>Alpha beta.</p>")
        self.assertIn("<del>Old</del>", html_paras[1])
        self.assertIn("<ins>New</ins>", html_paras[1])

    def test_identical_and_whitespace_only_entries_return_empty(self):
        same = "One paragraph.\n\nTwo paragraphs."
        self.assertEqual(paragraphs(same, same, "en"), [])
        self.assertEqual(paragraphs("One   paragraph.\n\nTwo  paragraphs.", "One paragraph.\n\nTwo paragraphs.", "en"), [])


if __name__ == "__main__":
    unittest.main()
