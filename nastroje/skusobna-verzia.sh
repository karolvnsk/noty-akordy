#!/bin/sh
# Pripraví skúšobnú verziu do podpriečinka skuska/ na zverejnenej stránke. Hlavnej aplikácie sa nedotkne.
# Použitie: sh nastroje/skusobna-verzia.sh <vetva alebo commit> <číslo skúšky>; potom git push origin gh-pages
set -e
V=$1; C=$2; export GIT_INDEX_FILE="$(git rev-parse --git-dir)/index-skuska"; rm -f "$GIT_INDEX_FILE"
stare=$(git rev-parse gh-pages)
git read-tree gh-pages; git rm -rq --cached --ignore-unmatch skuska >/dev/null; git read-tree --prefix=skuska/ "$V:web"
vymen() { git update-index --add --cacheinfo "100644,$(git hash-object -w --stdin),skuska/$1"; }
# vlastná vyrovnávacia pamäť, aby skúšobná verzia nezmazala súbory hlavnej aplikácie
git show "$V:web/sw.js" | sed -e "s/const APP = \"app-v[0-9]*\"/const APP = \"skuska-v$C\"/" -e 's#/^(app|lib)-v/#/^skuska-v/#' | vymen sw.js
git show "$V:web/manifest.webmanifest" | sed -e 's/"name":"Noty a akordy"/"name":"Noty a akordy, skúška"/' -e 's/"short_name":"Noty a akordy"/"short_name":"Omša skúška"/' | vymen manifest.webmanifest
git show "$V:web/index.html" | sed -e 's#<title>Noty a akordy</title>#<title>Noty a akordy, skúška</title><meta name="robots" content="noindex">#' -e 's#apple-mobile-web-app-title" content="Noty a akordy"#apple-mobile-web-app-title" content="Omša skúška"#' -e 's#</head><body>#</head><body><p class="skuska">Skúšobná verzia</p>#' | vymen index.html
strom=$(git write-tree); rm -f "$GIT_INDEX_FILE"
[ "$(git ls-tree gh-pages | grep -v '	skuska$')" = "$(git ls-tree "$strom" | grep -v '	skuska$')" ] || { echo "hlavná aplikácia by sa zmenila, končím"; exit 1; }
git update-ref refs/heads/gh-pages "$(git commit-tree "$strom" -p "$stare" -m "Skúšobná verzia $C")"; echo "pripravené: skuska-v$C"
