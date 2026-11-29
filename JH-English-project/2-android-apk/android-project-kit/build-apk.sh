#!/bin/sh
# Rebuilds JH-English.apk from ./android-project (needs Java 17+ and internet for the two tool downloads)
set -e
mkdir -p tools out
[ -f tools/apktool.jar ] || curl -L -o tools/apktool.jar https://github.com/iBotPeaches/Apktool/releases/download/v2.9.3/apktool_2.9.3.jar
[ -f tools/uber-apk-signer.jar ] || curl -L -o tools/uber-apk-signer.jar https://github.com/patrickfav/uber-apk-signer/releases/download/v1.3.0/uber-apk-signer-1.3.0.jar
java -jar tools/apktool.jar b android-project -o out/JH-English-unsigned.apk
java -jar tools/uber-apk-signer.jar --apks out/JH-English-unsigned.apk --ks jh-english.keystore --ksAlias jhenglish --ksPass jhenglish2026 --ksKeyPass jhenglish2026 --out signed --allowResign
echo "Done: signed/JH-English-aligned-signed.apk"
