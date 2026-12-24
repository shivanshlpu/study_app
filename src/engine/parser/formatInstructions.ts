export const CHATGPT_FORMAT_INSTRUCTIONS = `Format every multiple-choice question cleanly using this exact plain-text template so it imports with zero errors:

Q1. What is the SI unit of force?
A) Joule
B) Newton
C) Watt
D) Pascal
Answer: B
Topic: Physics
Explanation: Force is measured in newtons (1 N = 1 kg·m/s²).

Rules to follow:
1. Number questions sequentially as Q1., Q2., Q3. (or 1., 2., 3.).
2. Put each option on its own line starting with A), B), C), D).
3. Include "Answer: <LETTER>" immediately after each question's options (or put a clean key at the end like "1-B, 2-D").
4. "Topic:" and "Explanation:" lines are optional, one per question if known.
5. Do not merge multiple questions onto one line and avoid markdown code fences.`;
