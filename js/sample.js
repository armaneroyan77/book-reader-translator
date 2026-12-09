/* ---------- sample book (shows pictures, code and tables kept) ---------- */
export const SAMPLE = [
  `<h1>Chapter 1. Your First Program</h1>
<p>Every programmer remembers the first time a computer did exactly what they asked. In this chapter you will write a tiny program, run it, and understand <em>why</em> it works.</p>
<figure><svg viewBox="0 0 400 150" role="img" aria-label="Code goes in, result comes out"><rect x="10" y="40" width="110" height="70" rx="10" fill="#fde3cd" stroke="#e0762f"/><text x="65" y="80" text-anchor="middle" font-size="16" font-family="monospace">code</text><path d="M128 75h70" stroke="#1e1b16" stroke-width="3" marker-end="url(#ar)"/><rect x="205" y="30" width="80" height="90" rx="8" fill="#1e1b16"/><rect x="215" y="42" width="60" height="40" rx="3" fill="#8fd3a6"/><path d="M290 75h40" stroke="#1e1b16" stroke-width="3" marker-end="url(#ar)"/><text x="365" y="80" text-anchor="middle" font-size="16">result</text><defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z"/></marker></defs></svg><figcaption>Figure 1.1 — A program turns instructions into a result.</figcaption></figure>
<h2>Saying hello</h2>
<p>Open your editor and type the following lines carefully. Spaces at the start of a line matter in Python.</p>
<pre><code>def greet(name):
  message = "Hello, " + name + "!"
  return message

print(greet("Anna"))</code></pre>
<p>When you run it, the computer prints a friendly greeting. The keyword <code>def</code> creates a function, and <code>return</code> sends a value back.</p>
<table><thead><tr><th>Word</th><th>What it does</th></tr></thead><tbody><tr><td><code>def</code></td><td>defines a new function</td></tr><tr><td><code>return</code></td><td>gives back the result</td></tr><tr><td><code>print</code></td><td>shows text on the screen</td></tr></tbody></table>
<p>Try changing the name and running the program again. Small experiments like this are the fastest way to learn.</p>`,
];
