"""Tests of extract/timetree.py: the phase tree rebuilt from `faust -time`."""

import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "extract"))
import timetree  # noqa: E402


def names(nodes):
    return [n["name"] if "name" in n else n["label"] for n in nodes]


class Rebuild(unittest.TestCase):
    def test_post_order_with_depths(self):
        # a and b end before X, their parent; Y has no sub-phase.
        forest = timetree.rebuild([(1, "a", 1.0), (1, "b", 2.0), (0, "X", 4.0), (0, "Y", 1.0)])
        self.assertEqual(names(forest), ["X", "Y"])
        self.assertEqual(names(forest[0]["children"]), ["a", "b"])
        self.assertEqual(forest[1]["children"], [])

    def test_nested(self):
        forest = timetree.rebuild([(2, "c", 1.0), (1, "b", 2.0), (0, "a", 3.0)])
        self.assertEqual(names(forest[0]["children"][0]["children"]), ["c"])

    def test_labels_with_data(self):
        self.assertEqual(timetree.normalize("eta iteration 12 : 0 projection(s) harvested"),
                         "eta iteration N : N projection(s) harvested")
        self.assertEqual(timetree.normalize("L4 typeAnnotation"), "L4 typeAnnotation")
        self.assertEqual(timetree.normalize("ScalarCompiler::prepare2"), "ScalarCompiler::prepare2")


class Keys(unittest.TestCase):
    def keys(self, labels):
        return [k for k, _ in timetree.keyed([{"label": l} for l in labels])]

    def test_same_label_after_others_is_another_step(self):
        self.assertEqual(self.keys(["A", "B", "A"]), [("A", 0), ("B", 0), ("A", 1)])

    def test_same_label_in_a_row_is_a_loop(self):
        self.assertEqual(self.keys(["A", "A", "B", "A", "A"]),
                         [("A", 0), ("A", 0), ("B", 0), ("A", 1), ("A", 1)])


class Build(unittest.TestCase):
    def test_merge_two_compilations(self):
        one = [(1, "a", 1.0), (0, "X", 3.0)]
        two = [(1, "a", 2.0), (1, "b", 1.0), (0, "X", 4.0), (0, "Y", 1.0)]
        root, count = timetree.build([("p1", one), ("p2", two)], "root")
        self.assertEqual(count, 2)
        self.assertEqual(names(root["children"]), ["X", "Y"])
        x = root["children"][0]
        self.assertEqual(names(x["children"]), ["a", "b"])
        self.assertAlmostEqual(x["time"], 7.0)
        self.assertEqual(x["programs"], 2)
        self.assertEqual(x["children"][1]["programs"], 1)
        self.assertAlmostEqual(x["self"], 7.0 - 3.0 - 1.0)
        self.assertEqual(x["children"][0]["id"], "/X/a")

    def test_repeated_label_ids(self):
        forest = [(0, "A", 1.0), (0, "B", 1.0), (0, "A", 1.0)]
        root, _ = timetree.build([("p", forest)], "root")
        self.assertEqual([c["id"] for c in root["children"]], ["/A", "/B", "/A#2"])

    def test_loop_counts_entries(self):
        forest = [(0, "A", 1.0), (0, "A", 2.0), (0, "B", 1.0)]
        root, _ = timetree.build([("p", forest)], "root")
        a = root["children"][0]
        self.assertEqual((a["entries"], a["programs"]), (2, 1))
        self.assertAlmostEqual(a["time"], 3.0)


if __name__ == "__main__":
    unittest.main()
