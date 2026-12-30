npx firebase emulators:exec --project demo-p "node regole.mjs 2>/dev/null; node voce.mjs" 2>&1 | grep -v "hosting:" | tee -a ../schermate/log.txt; exit 0
