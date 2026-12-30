npx firebase emulators:exec --project demo-p "node wifi.mjs" 2>&1 | grep -v "hosting:" | tee -a ../schermate/log.txt; exit 0
