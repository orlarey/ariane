"""Judge of the code model: the rules that codemodel.py applies to an index."""

import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "extract"))
from codemodel import (branches, clean_comment, comments_of, comments_shown, directives_of, has_pourquoi, last_block,  # noqa: E402
                       name_position, overriders_of, reachable, targets)


def fn(file, steps=(), overrides=()):
    return {"file": file, "steps": list(steps), "overrides": list(overrides)}


class BranchTest(unittest.TestCase):
    def test_the_directives_that_lead_to_a_line(self):
        self.assertEqual(directives_of("#  if A /* x */ && \\\n  B  // y\n#ifdef C\n#else\n#endif\n#else\n#endif\n#else\n"),
                         {1: [[1, "#if A && B"]], 3: [[3, "#ifdef C"]], 4: [[3, "#ifdef C"], [4, "#else"]],
                          6: [[1, "#if A && B"], [6, "#else"]]})
        # what is in a comment or in a string of several lines is not a directive
        self.assertEqual(directives_of('/*\n#if A\n*/\ns = R"(\n#if B\n)";\n/* c */ #if D == \'#\'\n'), {7: [[7, "#if D == '#'"]]})

    def test_a_range_is_cut_at_the_directives_of_the_same_if(self):
        at = directives_of("#if A\nx\n#elif B\ny\n#if C\n#else\nz\n#endif\n#else\nt\n#endif\n")
        a, b, e = [1, "#if A"], [3, "#elif B"], [9, "#else"]
        self.assertEqual(branches([[3, 11]], at), [[3, 9, [a, b]], [9, 11, [a, b, e]]])
        self.assertEqual(branches([[1, 3]], at), [[1, 3, [a]]])
        self.assertEqual(branches([[2, 4]], at), [[2, 4, []]])              # a line that is no directive: no condition


class CommentTest(unittest.TestCase):
    def test_markers_and_decorations_go(self):
        raw = "/**\n * @brief Join two forms.\n *\n * Sound by convexity.\n */"
        self.assertEqual(clean_comment(raw), "@brief Join two forms.\n\nSound by convexity.")
        self.assertEqual(clean_comment("//-------\n// constructors\n//-------"), "constructors")
        self.assertEqual(clean_comment("/// A power of two constants"), "A power of two constants")

    def test_the_last_block_is_the_one_of_the_declaration(self):
        self.assertEqual(clean_comment("/**\n * Access a delayed signal.\n */\n/** Raw access. */\n/**\n * Census of the reads,\n * per signal.\n */"),
                         "Census of the reads,\nper signal.")
        self.assertEqual(clean_comment("/* HELPERS */\n/** The number of cycles. */"), "The number of cycles.")
        # // lines in a row are one block; a /* */ next to them is another, on either side
        self.assertEqual(clean_comment("// Collect the leaves\n    // of a tree.\n/** The primitive. */"), "The primitive.")
        self.assertEqual(clean_comment("/** A graph. */\n// The order of its nodes,\n\t// by serial."), "The order of its nodes,\nby serial.")

    def test_a_decoration_is_not_the_last_block(self):
        self.assertEqual(clean_comment("/*****/\n/* Signals */\n/*****/"), "Signals")
        self.assertEqual(clean_comment("/** Compile a list. */\n////////////"), "Compile a list.")
        self.assertEqual(clean_comment("/*****/\n//-----"), "")

    def test_markers_within_a_block_do_not_cut_it(self):
        self.assertEqual(clean_comment("/**\n * See http://faust.grame.fr\n * // kept\n */"), "See http://faust.grame.fr\n// kept")
        self.assertEqual(clean_comment("// matches src/*.dsp\n// and lib/*.lib */"), "matches src/*.dsp\nand lib/*.lib")

    def test_the_comment_that_touches_a_line(self):
        def above(text):
            return {k: clean_comment(v) for k, v in comments_of(text)[0].items()}
        self.assertEqual(above("// Adds one.\nint f();\n"), {2: "Adds one."})
        self.assertEqual(above("/* Adds\n * one. */  \n  int f();\n"), {3: "Adds\none."})
        self.assertEqual(above("\n\n// a\n// b\n\n// c\nint f();\n"), {4: "a", 5: "a\nb", 7: "c"})
        self.assertEqual(comments_of("/// First.\n/** Then. */\nint f();\n")[0][3], "/// First.\n/** Then. */")
        # the comment of a line of code, and what goes on from it, is not the one of the next line
        self.assertEqual(above("int a;  // the a\n        // of f\nint f();\n"), {})
        self.assertEqual(above("int a;  // the a\n\n// Adds one.\nint f();\n"), {4: "Adds one."})
        self.assertEqual(above("int a;  // the a\n// Adds one.\nint f();\n"), {3: "Adds one."})
        self.assertEqual(comments_of("// x\n\nint a,\n  b;  // the b\n      // of f\nint f();\n")[1], {4: "// the b\n      // of f"})
        # what a string holds is not a comment, and a quote in a comment opens no string
        self.assertEqual(above('s = "// no";\nc = \'"\';\n// don\'t\nint f();\n'), {4: "don't"})
        self.assertEqual(above('s = R"x(\n// no\n)x";\nint f();\n'), {})
        self.assertEqual(above("int f() { /* here */ return 1; }\nint g();\n"), {})

    def test_the_two_comments_of_a_declaration(self):
        one, two = "Opens the file number n.", "Opens a file, or fails."
        self.assertEqual(comments_shown(one, two), (one, two))                     # the definition first
        self.assertEqual(comments_shown("", two), (two, ""))
        self.assertEqual(comments_shown(one, ""), (one, ""))
        self.assertEqual(comments_shown("", ""), ("", ""))
        # one that holds every word of the other, in order, is enough: whichever it is
        self.assertEqual(comments_shown("Opens the file.", "opens the\nfile, or fails"), ("opens the\nfile, or fails", ""))
        self.assertEqual(comments_shown("Opens the file, or fails", "Opens the file."), ("Opens the file, or fails", ""))
        self.assertEqual(comments_shown("Opens the file.", "opens the file"), ("Opens the file.", ""))
        self.assertEqual(comments_shown("The file it opens", "Opens the file"), ("The file it opens", "Opens the file"))
        # a title is not added to a comment
        self.assertEqual(comments_shown("FILES", two), (two, ""))
        self.assertEqual(comments_shown(one, "Files functions"), (one, ""))
        self.assertEqual(comments_shown("FILES", "helpers"), ("FILES", ""))

    def test_the_line_of_the_last_block(self):
        self.assertEqual(last_block("/* FILES\n */\n// Opens\n// it.\n//----"), ("Opens\nit.", 2))
        self.assertEqual(last_block("/** Opens it. */"), ("Opens it.", 0))
        self.assertEqual(last_block("//----"), ("", 0))

    def test_pourquoi_needs_three_words(self):
        self.assertFalse(has_pourquoi("accessors"))
        self.assertFalse(has_pourquoi("Foreign variables"))
        self.assertTrue(has_pourquoi("Read a value from a table."))


class ReachTest(unittest.TestCase):
    def setUp(self):
        self.functions = {
            "main": fn("compiler/main.cpp", [{"target": "run"}, {"target": "tree", "name": "cons"}]),
            "run": fn("compiler/a.cpp", [{"target": "Base::go", "virtual": True},
                                         {"target": "thread", "reference": True}]),
            "A::go": fn("compiler/a.cpp", [{"target": "deep"}], overrides=["Base::go"]),
            "B::go": fn("compiler/b.cpp", overrides=["A::go"]),
            "thread": fn("compiler/a.cpp"),
            "deep": fn("compiler/a.cpp"),
            "tree": fn("compiler/tlib/tree.cpp", [{"target": "hidden"}]),
            "hidden": fn("compiler/a.cpp"),
        }
        self.over = overriders_of(self.functions)

    def test_overriders_are_transitive(self):
        self.assertEqual(sorted(self.over["Base::go"]), ["A::go", "B::go"])

    def test_pure_virtual_target_has_only_overriders(self):
        self.assertEqual(sorted(targets({"target": "Base::go", "virtual": True}, self.functions, self.over)),
                         ["A::go", "B::go"])

    def test_reach_stops_at_infrastructure(self):
        r = reachable("main", self.functions, self.over, lambda f: f["file"].startswith("compiler/tlib/"))
        self.assertEqual(r, {"main", "run", "A::go", "B::go", "thread", "deep"})


class PositionTest(unittest.TestCase):
    def test_columns_are_characters(self):
        raw = ['    s = "é"; f(x);'.encode()]
        step = {"name": "f", "line": 10, "col": len('    s = "é"; '.encode()) + 1}
        self.assertEqual(name_position(step, raw, 10), [0, len('    s = "é"; '), 1])

    def test_member_call_starts_at_object(self):
        raw = [b"    obj->work(1);"]
        self.assertEqual(name_position({"name": "work", "line": 3, "col": 5}, raw, 3), [0, 9, 4])

    def test_name_not_written(self):
        self.assertIsNone(name_position({"name": "operator=", "line": 1, "col": 1}, [b"a = b;"], 1))


if __name__ == "__main__":
    unittest.main()
