#!/usr/bin/env python3
"""Verify the classification baseline class is chosen from training labels only."""
import sys
from pathlib import Path
import numpy as np
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'python'))
import yield_lab

# Test labels are mostly positive, but training labels are mostly negative.
actual = np.array([1, 1, 1, 1, 0], dtype=np.int8)
probability = np.array([0.8, 0.7, 0.9, 0.6, 0.2], dtype=float)
train_labels = np.array([0, 0, 0, 0, 1], dtype=np.int8)
metrics = yield_lab._classification_metrics(actual, probability, train_labels)
assert metrics['positive_rate'] == 0.8
assert metrics['baseline']['train_positive_rate'] == 0.2
assert metrics['baseline']['majority_class'] == 0
assert metrics['baseline']['majority_source'] == 'training_labels_only'
assert metrics['baseline']['accuracy'] == 0.2
print(metrics['baseline'])
