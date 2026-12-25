#!/bin/sh
# Syntax-Prüfung für JavaScript-Dateien ohne Node (nutzt die JavaScript-Engine von macOS).
# Aufruf: tools/i18n/jscheck.sh datei.js [weitere.js …]
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
rc=0
for f in "$@"; do
  out=$("$JSC" -e "try { checkSyntax('$f'); print('OK  $f'); } catch (e) { print('FEHLER  $f: ' + e); }")
  echo "$out"
  case "$out" in OK*) ;; *) rc=1 ;; esac
done
exit $rc
