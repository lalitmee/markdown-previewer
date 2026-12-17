---
date: 2026-12-17
status: Approved
tags: [math, katex, latex, equations]
---

# Mathematical Equations (KaTeX)

## Inline Math

The quadratic formula solves $ax^2 + bx + c = 0$ with $x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}$, and Euler's identity connects five fundamental constants: $e^{i\pi} + 1 = 0$.

Code spans with dollar signs stay untouched: `$HOME/bin`, `echo $PATH`, and `$100` in backticks.

## Display Equations

### Bayes' Theorem

$$
P(A \mid B) = \frac{P(B \mid A)\,P(A)}{P(B)}
$$

### Gaussian Integral

$$
\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}
$$

### Matrix Multiplication

$$
\begin{bmatrix}
a & b \\
c & d
\end{bmatrix}
\begin{bmatrix}
x \\
y
\end{bmatrix}
=
\begin{bmatrix}
ax + by \\
cx + dy
\end{bmatrix}
$$

### Summation & Complexity

$$
\sum_{k=1}^{n} k = \frac{n(n + 1)}{2} \implies O(n^2)
$$
