export const LANGUAGES = [
  {
    id: "c",
    label: "C",
    monaco: "c",
    file: "main.c",
    version: "gcc 14",
    template: `#include <stdio.h>

int main(void) {
    int n;
    printf("How many terms? ");
    if (scanf("%d", &n) != 1) n = 5;

    int sum = 0;
    for (int i = 1; i <= n; i++) {
        sum += i;
    }
    printf("Sum of 1..%d = %d\\n", n, sum);
    return 0;
}
`,
  },
  {
    id: "cpp",
    label: "C++",
    monaco: "cpp",
    file: "main.cpp",
    version: "g++ 14",
    template: `#include <iostream>
#include <numeric>
#include <vector>

int main() {
    std::vector<int> values{4, 8, 15, 16, 23, 42};
    int total = std::accumulate(values.begin(), values.end(), 0);

    std::cout << "Values: ";
    for (int value : values) std::cout << value << ' ';
    std::cout << "\\nTotal = " << total << '\\n';
    return 0;
}
`,
  },
  {
    id: "java",
    label: "Java",
    monaco: "java",
    file: "Main.java",
    version: "OpenJDK 21",
    template: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);
        System.out.print("Your name: ");
        String name = scanner.hasNextLine() ? scanner.nextLine() : "learner";

        System.out.println("Hello, " + name + "!");
        for (int step = 1; step <= 3; step++) {
            System.out.println("Step " + step);
        }
    }
}
`,
  },
  {
    id: "python",
    label: "Python",
    monaco: "python",
    file: "main.py",
    version: "CPython 3.13",
    template: `def fizzbuzz(limit):
    for number in range(1, limit + 1):
        if number % 15 == 0:
            print("FizzBuzz")
        elif number % 3 == 0:
            print("Fizz")
        elif number % 5 == 0:
            print("Buzz")
        else:
            print(number)


fizzbuzz(15)
`,
  },
  {
    id: "javascript",
    label: "JavaScript",
    monaco: "javascript",
    file: "main.js",
    version: "Node 24",
    template: `const students = [
  { name: "Aarav", marks: 82 },
  { name: "Diya", marks: 91 },
  { name: "Kabir", marks: 67 },
];

const topper = students.reduce((best, student) => (student.marks > best.marks ? student : best));
const average = students.reduce((total, student) => total + student.marks, 0) / students.length;

console.log(\`Topper: \${topper.name} (\${topper.marks})\`);
console.log("Average:", average.toFixed(1));
`,
  },
  {
    id: "typescript",
    label: "TypeScript",
    monaco: "typescript",
    file: "main.ts",
    version: "esbuild + Node 24",
    template: `type Student = { name: string; marks: number };

const students: Student[] = [
  { name: "Aarav", marks: 82 },
  { name: "Diya", marks: 91 },
];

const average =
  students.reduce((total, student) => total + student.marks, 0) / students.length;

console.log(\`Average marks: \${average.toFixed(1)}\`);
`,
  },
  {
    id: "kotlin",
    label: "Kotlin",
    monaco: "kotlin",
    file: "main.kt",
    version: "Kotlin 2.1 / JVM 21",
    template: `data class Student(val name: String, val marks: Int)

fun main() {
    val students = listOf(
        Student("Aarav", 82),
        Student("Diya", 91),
        Student("Kabir", 67),
    )

    val topper = students.maxByOrNull { it.marks }
    println("Topper: \${topper?.name} (\${topper?.marks})")
    println("Average: \${students.map { it.marks }.average()}")
}
`,
  },
  {
    id: "php",
    label: "PHP",
    monaco: "php",
    file: "main.php",
    version: "PHP 8.4",
    template: `<?php
$students = [
    ["name" => "Aarav", "marks" => 82],
    ["name" => "Diya", "marks" => 91],
];

$total = array_sum(array_column($students, "marks"));
echo "Average marks: " . ($total / count($students)) . PHP_EOL;

foreach ($students as $student) {
    echo $student["name"] . " scored " . $student["marks"] . PHP_EOL;
}
`,
  },
  {
    id: "csharp",
    label: "C#",
    monaco: "csharp",
    file: "Main.cs",
    version: "Mono 6.12",
    template: `using System;
using System.Linq;

class Program
{
    static void Main()
    {
        int[] marks = { 82, 91, 67, 74 };
        Console.WriteLine("Average: " + marks.Average());

        foreach (int mark in marks.Where(value => value >= 80))
        {
            Console.WriteLine("Distinction: " + mark);
        }
    }
}
`,
  },
  {
    id: "go",
    label: "Go",
    monaco: "go",
    file: "main.go",
    version: "Go 1.24",
    template: `package main

import "fmt"

func main() {
	marks := []int{82, 91, 67, 74}
	total := 0
	for _, mark := range marks {
		total += mark
	}

	fmt.Printf("Average: %.2f\\n", float64(total)/float64(len(marks)))
	for _, mark := range marks {
		if mark >= 80 {
			fmt.Println("Distinction:", mark)
		}
	}
}
`,
  },
  {
    id: "rust",
    label: "Rust",
    monaco: "rust",
    file: "main.rs",
    version: "rustc 1.85",
    template: `fn main() {
    let marks = [82, 91, 67, 74];
    let total: i32 = marks.iter().sum();

    println!("Average: {:.2}", total as f64 / marks.len() as f64);
    for mark in marks.iter().filter(|mark| **mark >= 80) {
        println!("Distinction: {}", mark);
    }
}
`,
  },
  {
    id: "ruby",
    label: "Ruby",
    monaco: "ruby",
    file: "main.rb",
    version: "Ruby 3.3",
    template: `students = { "Aarav" => 82, "Diya" => 91, "Kabir" => 67 }

students.each do |name, marks|
  puts "#{name}: #{marks}"
end

average = students.values.sum.to_f / students.size
puts format("Average: %.2f", average)
`,
  },
  {
    id: "bash",
    label: "Bash",
    monaco: "shell",
    file: "main.sh",
    version: "Bash 5.2",
    template: `#!/usr/bin/env bash
marks=(82 91 67 74)
total=0

for mark in "\${marks[@]}"; do
  total=$((total + mark))
done

echo "Average: $((total / \${#marks[@]}))"
for mark in "\${marks[@]}"; do
  if (( mark >= 80 )); then
    echo "Distinction: $mark"
  fi
done
`,
  },
  {
    id: "sql",
    label: "SQL",
    monaco: "sql",
    file: "main.sql",
    version: "SQLite 3.46",
    template: `CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT, marks INTEGER);

INSERT INTO students (name, marks) VALUES
  ('Aarav', 82),
  ('Diya', 91),
  ('Kabir', 67);

SELECT name, marks FROM students WHERE marks >= 80 ORDER BY marks DESC;
SELECT ROUND(AVG(marks), 2) AS average_marks FROM students;
`,
  },
  {
    id: "lua",
    label: "Lua",
    monaco: "lua",
    file: "main.lua",
    version: "Lua 5.4",
    template: `local marks = { 82, 91, 67, 74 }
local total = 0

for _, mark in ipairs(marks) do
  total = total + mark
end

print(string.format("Average: %.2f", total / #marks))
`,
  },
  {
    id: "perl",
    label: "Perl",
    monaco: "perl",
    file: "main.pl",
    version: "Perl 5.40",
    template: `use strict;
use warnings;

my @marks = (82, 91, 67, 74);
my $total = 0;
$total += $_ for @marks;

printf "Average: %.2f\\n", $total / @marks;
`,
  },
  {
    id: "swift",
    label: "Swift",
    monaco: "swift",
    file: "main.swift",
    version: "Swift 6.4",
    template: `import Foundation

let marks = [82, 91, 67, 74]
let total = marks.reduce(0, +)
let average = Double(total) / Double(marks.count)

print("Marks: \\(marks.map(String.init).joined(separator: ", "))")
print(String(format: "Average: %.2f", average))
`,
  },
  {
    id: "dart",
    label: "Dart",
    monaco: "dart",
    file: "main.dart",
    version: "Dart 3.14",
    template: `void main() {
  final marks = [82, 91, 67, 74];
  final total = marks.reduce((a, b) => a + b);
  final average = total / marks.length;

  print('Marks: \${marks.join(', ')}');
  print('Average: \${average.toStringAsFixed(2)}');
}
`,
  },
  {
    id: "r",
    label: "R",
    monaco: "r",
    file: "main.R",
    version: "R 4.5",
    template: `marks <- c(82, 91, 67, 74)
total <- sum(marks)
average <- mean(marks)

cat("Marks:", marks, "\\n")
cat(sprintf("Total: %d, Average: %.2f\\n", total, average))
`,
  },
  {
    "id": "latex",
    "label": "LaTeX",
    "monaco": "latex",
    "file": "main.tex",
    "version": "pdfTeX",
    "template": "\\documentclass[12pt,a4paper]{article}\n\\usepackage[utf8]{inputenc}\n\\usepackage[T1]{fontenc}\n\\usepackage{amsmath,amssymb}\n\\title{My First LaTeX Document}\n\\author{Student}\n\\date{\\today}\n\n\\begin{document}\n\\maketitle\n\n\\section{Introduction}\nWrite your document here.\n\n\\section{Mathematics}\n\\[\nE = mc^2\n\\]\n\n\\end{document}"
  },
];

export const languageById = new Map(LANGUAGES.map((language) => [language.id, language]));

const DETECTION_RULES = [
  { id: "latex", weight: [[/\\documentclass(?:\[[^\]]*\])?\s*\{[^}]+\}/, 14], [/\\begin\{document\}/, 12], [/\\usepackage(?:\[[^\]]*\])?\s*\{[^}]+\}/, 8], [/\\(?:begin|end)\{(?:equation\*?|align\*?|tikzpicture|itemize|enumerate)\}/, 7], [/\\(?:section|subsection|chapter)\*?\s*\{/, 4], [/\\(?:frac|sqrt|sum|int|alpha|beta)\b/, 2]] },
  { id: "php", weight: [[/<\?php/i, 10], [/\$\w+\s*=/, 1], [/echo\s+/, 1]] },
  { id: "csharp", weight: [[/using\s+System\s*;/i, 8], [/Console\.(Write|Read)/, 8], [/\bnamespace\s+\w+/, 3], [/static\s+void\s+Main\s*\(/, 6]] },
  { id: "kotlin", weight: [[/fun\s+main\s*\(/, 8], [/\bval\s+\w+/, 2], [/\bdata\s+class\b/, 5], [/println\(/, 2], [/\?\./, 1]] },
  { id: "go", weight: [[/^\s*package\s+main\b/m, 8], [/func\s+main\s*\(/, 8], [/fmt\.(Print|Scan)/, 4], [/:=/, 2]] },
  { id: "rust", weight: [[/fn\s+main\s*\(/, 8], [/println!/, 8], [/let\s+mut\b/, 4], [/use\s+std::/, 6]] },
  { id: "cpp", weight: [[/#include\s*<iostream>/, 9], [/std::/, 4], [/using\s+namespace\s+std/, 6], [/\bcout\b|\bcin\b/, 3], [/#include\s*<vector>/, 4], [/\btemplate\s*</, 2]] },
  { id: "c", weight: [[/#include\s*<(stdio|stdlib|string)\.h>/, 9], [/\bprintf\s*\(/, 3], [/\bscanf\s*\(/, 2], [/int\s+main\s*\(/, 2]] },
  { id: "java", weight: [[/public\s+static\s+void\s+main/, 9], [/System\.out\.print/, 8], [/import\s+java\./, 7], [/String\[\]\s+\w+/, 5], [/public\s+class\s+\w+/, 3]] },
  { id: "typescript", weight: [[/:\s*(string|number|boolean|void)\b/, 5], [/\binterface\s+\w+\s*\{/, 5], [/\btype\s+\w+\s*=/, 3], [/console\.log/, 3], [/:\s*\w+\[\]/, 3]] },
  { id: "javascript", weight: [[/console\.log/, 7], [/\bconst\s+\w+\s*=/, 2], [/=>/, 2], [/\brequire\s*\(/, 3], [/\bfunction\s+\w*\s*\(/, 2], [/document\./, 3]] },
  { id: "python", weight: [[/^\s*def\s+\w+\s*\(.*\)\s*:/m, 6], [/^\s*(if|for|while|elif|else|try|except|with)\b.*:\s*$/m, 3], [/\bprint\s*\(/, 3], [/^\s*import\s+\w+/m, 2], [/if\s+__name__\s*==/, 6], [/\bNone\b|\bTrue\b|\bFalse\b/, 2]] },
  { id: "ruby", weight: [[/^\s*puts\s+/m, 5], [/\bdo\s*\|\w+/, 6], [/^\s*end\s*$/m, 2], [/\bdef\s+\w+.*\n/, 2], [/require\s+['"]/, 2]] },
  { id: "bash", weight: [[/^#!.*\b(bash|sh)\b/, 10], [/\becho\s+"/, 3], [/^\s*(fi|then|esac)\s*$/m, 4], [/\$\(\w/, 2], [/\$\{\w+\[@\]\}/, 4]] },
  { id: "sql", weight: [[/\bSELECT\b[\s\S]*\bFROM\b/i, 6], [/\bCREATE\s+TABLE\b/i, 7], [/\bINSERT\s+INTO\b/i, 6], [/\bGROUP\s+BY\b/i, 3]] },
  { id: "lua", weight: [[/\blocal\s+\w+\s*=/, 4], [/\bipairs\s*\(/, 6], [/\bfunction\s+\w+\s*\(/, 2], [/^\s*end\s*$/m, 2], [/\.\./, 1]] },
  { id: "perl", weight: [[/use\s+strict/, 9], [/\bmy\s+[$@%]\w+/, 6], [/=~/, 4], [/^\s*print\s+"/m, 2]] },
  { id: "swift", weight: [[/^\s*import\s+(Foundation|SwiftUI|UIKit|Cocoa)\b/m, 9], [/\bfunc\s+\w+\s*\([^)]*\)\s*(?:->|throws)/, 7], [/\bguard\s+let\b/, 7], [/\\\(/, 4], [/\blet\s+\w+\s*:\s*\[?\w+/, 4]] },
  { id: "dart", weight: [[/^\s*void\s+main\s*\(\s*\)/m, 9], [/\bimport\s+'package:/, 9], [/\bfinal\s+\w+\s*=\s*[^;]+;/, 4], [/\bList<\w+>/, 4], [/@override\b/, 5], [/\bprint\(/, 2]] },
  { id: "r", weight: [[/<-/, 7], [/\b(cat|paste0?|sprintf)\s*\(/, 5], [/\bdata\.frame\s*\(/, 8], [/\blibrary\s*\(\s*\w+\s*\)/, 7], [/\bfunction\s*\(\s*\w*\s*\)\s*\{/, 3]] },
];

export function detectLanguage(code) {
  if (!code || !code.trim()) return null;
  const scores = new Map();
  for (const rule of DETECTION_RULES) {
    let score = 0;
    for (const [pattern, weight] of rule.weight) {
      if (pattern.test(code)) score += weight;
    }
    if (score > 0) scores.set(rule.id, score);
  }
  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return null;
  const [id, top] = ranked[0];
  const second = ranked[1]?.[1] || 0;
  const confidence = Math.round((top / (top + second + 2)) * 100);
  return { id, confidence: Math.min(99, Math.max(45, confidence)), runnerUp: ranked[1]?.[0] || null };
}

export const SYMBOLS = [
  "{", "}", "(", ")", "[", "]", ";", ":", "=", "==", "!=", "<", ">", "<=", ">=",
  "+", "-", "*", "/", "%", "#", '"', "'", "&&", "||", "!", "_", "->", "=>", ",", ".",
];

export const ERROR_HINTS = [
  { match: /Segmentation fault|SIGSEGV/i, title: "Memory access crash", advice: "Check array indexes and pointers; the program read or wrote outside its own memory." },
  { match: /timed out|time limit/i, title: "Execution timed out", advice: "The program did not finish in time. Look for an infinite loop or a loop waiting for input that was never provided." },
  { match: /IndentationError|TabError/, title: "Indentation problem", advice: "Python uses indentation for blocks. Keep a consistent number of spaces for each level." },
  { match: /NameError: name '(\w+)' is not defined/, title: "Unknown variable", advice: "A variable or function is used before it is defined. Check spelling and the order of the lines." },
  { match: /TypeError/, title: "Type mismatch", advice: "Values of different types were combined. Convert one of them, for example int(text) or str(number)." },
  { match: /IndexError/, title: "Index out of range", advice: "The index is outside the list or array. Remember indexes start at 0 and stop at length - 1." },
  { match: /KeyError/, title: "Missing key", advice: "The dictionary does not contain that key. Check the spelling or use .get(key)." },
  { match: /ZeroDivisionError|divide by zero/i, title: "Division by zero", advice: "Check the divisor before dividing." },
  { match: /RecursionError|stack overflow/i, title: "Recursion never stops", advice: "Every recursive function needs a base case that returns without calling itself again." },
  { match: /cannot find symbol/, title: "Unknown name", advice: "Java could not resolve a name. Check the spelling, the variable scope, and the required import." },
  { match: /incompatible types/, title: "Type mismatch", advice: "The value does not match the declared type. Convert it explicitly or change the declaration." },
  { match: /is not defined/, title: "Unknown variable", advice: "JavaScript could not find that name. Declare it with const or let before use." },
  { match: /Unexpected token|SyntaxError/, title: "Syntax error", advice: "Something is missing or extra near the reported line: a bracket, quote, or semicolon." },
  { match: /Cannot read propert(?:y|ies) of (undefined|null)/, title: "Reading from an empty value", advice: "The object is undefined or null. Guard the access or check why the value was never assigned." },
  { match: /CS1002|; expected/, title: "Missing semicolon", advice: "C# statements end with a semicolon." },
  { match: /CS0103/, title: "Unknown name", advice: "The name does not exist in this scope. Check spelling and using directives." },
  { match: /declared and not used/, title: "Unused variable", advice: "Go rejects unused variables. Remove it or use the blank identifier _." },
  { match: /missing return/, title: "Missing return", advice: "A function that returns a value must return on every path." },
  { match: /E0308|mismatched types/, title: "Type mismatch", advice: "Rust types must match exactly. Use an explicit conversion such as as or parse()." },
  { match: /Parse error/, title: "PHP parse error", advice: "PHP could not read the file. Check missing semicolons, unbalanced braces, and open PHP tags." },
  { match: /syntax error, unexpected/, title: "Ruby syntax error", advice: "Check that every def, do, and if has a matching end." },
  { match: /expected ‘;’|expected ';'/, title: "Missing semicolon", advice: "C and C++ statements end with a semicolon." },
  { match: /undefined reference to/, title: "Missing definition", advice: "A function is declared but never defined, or a library is not linked." },
  { match: /No such file or directory/, title: "Missing file or command", advice: "The program tried to open a file that does not exist in the sandbox. Programs start in an empty directory." },
  { match: /not installed on this server/, title: "Toolchain unavailable", advice: "This language runtime is not installed on the server. Install it and reload the page." },
];

export function hintFor(result) {
  const text = `${result?.buildOutput || ""}\n${result?.stderr || ""}`;
  if (!text.trim()) return null;
  for (const hint of ERROR_HINTS) {
    const match = text.match(hint.match);
    if (match) {
      let advice = hint.advice;
      if (hint.match.source.includes("(\\w+)") && match[1]) {
        advice = `The name "${match[1]}" is used before it is defined. Check spelling and the order of the lines.`;
      }
      return { title: hint.title, advice, snippet: match[0].slice(0, 80) };
    }
  }
  return null;
}
