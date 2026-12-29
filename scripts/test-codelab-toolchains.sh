#!/usr/bin/env bash
set -u
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
PASS=0
FAIL=0
MISSING=0

run_test() {
  name="$1"; shift
  if output=$("$@" 2>&1); then
    if grep -Eq '(^|[^0-9])4([^0-9]|$)' <<< "$output"; then
      printf 'PASS            %s\n' "$name"; PASS=$((PASS+1))
    else
      printf 'FAIL            %s (expected output 4)\n' "$name"
      echo "$output" | tail -5
      FAIL=$((FAIL+1))
    fi
  else
    printf 'FAIL            %s\n' "$name"
    echo "$output" | tail -8
    FAIL=$((FAIL+1))
  fi
}

not_installed() {
  printf 'NOT INSTALLED   %s\n' "$1"
  MISSING=$((MISSING+1))
}

printf '\n=== RAKINI CODE LAB: 20 LANGUAGE TESTS ===\n\n'

printf 'fun main() { println(2 + 2) }\n' > "$TMP/Main.kt"
run_test Kotlin bash -c "kotlinc '$TMP/Main.kt' -include-runtime -d '$TMP/main.jar' && java -jar '$TMP/main.jar'"

run_test PHP php -r 'echo 2+2, PHP_EOL;'

printf 'using System; class MainClass { static void Main() { Console.WriteLine(2+2); } }\n' > "$TMP/Main.cs"
run_test CSharp bash -c "mcs -out:'$TMP/main.exe' '$TMP/Main.cs' && mono '$TMP/main.exe'"

printf 'package main\nimport "fmt"\nfunc main(){fmt.Println(2+2)}\n' > "$TMP/main.go"
run_test Go go run "$TMP/main.go"

run_test Ruby ruby -e 'puts 2+2'
run_test Bash bash -c 'echo $((2+2))'
run_test SQL bash -c "echo 'select 2+2;' | sqlite3 :memory:"

printf 'fn main(){println!("{}",2+2);}\n' > "$TMP/main.rs"
run_test Rust bash -c "rustc '$TMP/main.rs' -o '$TMP/main' && '$TMP/main'"

run_test Lua lua -e 'print(2+2)'
run_test Perl perl -e 'print 2+2, "\n"'

printf 'print(2 + 2)\n' > "$TMP/main.swift"
run_test Swift swift "$TMP/main.swift"

printf 'void main() { print(2 + 2); }\n' > "$TMP/main.dart"
run_test Dart dart "$TMP/main.dart"

printf 'disp(2+2);\nexit;\n' > "$TMP/main.sce"
run_test Scilab scilab-cli -nb -f "$TMP/main.sce"

if command -v sas >/dev/null 2>&1; then
  printf 'NOT TESTED       SAS (executable found; licensed runtime test required)\n'
else
  not_installed SAS
fi

if command -v matlab >/dev/null 2>&1; then
  run_test MATLAB matlab -batch 'disp(2+2)'
else
  not_installed MATLAB
fi

printf '\\documentclass{article}\n\\begin{document}\nRakini LaTeX test: $2+2=4$.\n\\end{document}\n' > "$TMP/main.tex"
if pdflatex -interaction=nonstopmode -halt-on-error -output-directory="$TMP" "$TMP/main.tex" >/dev/null 2>&1 && test -s "$TMP/main.pdf"; then
  printf 'PASS            LaTeX (PDF generated)\n'; PASS=$((PASS+1))
else
  printf 'FAIL            LaTeX (PDF generation failed)\n'; FAIL=$((FAIL+1))
fi

run_test SageMath sage -c 'print(2+2)'
run_test Julia julia -e 'println(2+2)'

printf '#eval 2 + 2\n' > "$TMP/Main.lean"
run_test Lean lean "$TMP/Main.lean"

run_test R Rscript -e 'cat(2+2,"\n")'

printf '\n=== FINAL SUMMARY ===\n'
printf 'PASS: %s | FAIL: %s | NOT INSTALLED: %s | TOTAL: %s\n' "$PASS" "$FAIL" "$MISSING" "$((PASS+FAIL+MISSING))"
if (( FAIL > 0 )); then exit 1; fi
