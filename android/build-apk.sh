#!/bin/sh
# Builds JH-English.apk from this folder.  Needs: Java 17+, curl, and a signing key.
#   KEYSTORE_PASS=your-password ./build-apk.sh        (creates jh-english.keystore the first time)
# Keep jh-english.keystore PRIVATE (it is git-ignored). Future updates must use the same key.
set -e
[ -n "$KEYSTORE_PASS" ] || { echo "Set KEYSTORE_PASS first, e.g.  KEYSTORE_PASS=myPassword ./build-apk.sh"; exit 1; }
mkdir -p tools out
[ -f tools/apktool.jar ] || curl -L -o tools/apktool.jar https://github.com/iBotPeaches/Apktool/releases/download/v2.9.3/apktool_2.9.3.jar
[ -f tools/uber-apk-signer.jar ] || curl -L -o tools/uber-apk-signer.jar https://github.com/patrickfav/uber-apk-signer/releases/download/v1.3.0/uber-apk-signer-1.3.0.jar
[ -f jh-english.keystore ] || keytool -genkeypair -keystore jh-english.keystore -alias jhenglish -keyalg RSA -keysize 2048 -validity 10000 -storepass "$KEYSTORE_PASS" -keypass "$KEYSTORE_PASS" -dname "CN=JH English, O=JH, C=BD"
java -jar tools/apktool.jar b . -o out/JH-English-unsigned.apk
java -jar tools/uber-apk-signer.jar --apks out/JH-English-unsigned.apk --ks jh-english.keystore --ksAlias jhenglish --ksPass "$KEYSTORE_PASS" --ksKeyPass "$KEYSTORE_PASS" --out signed --allowResign
echo "Done: signed/JH-English-aligned-signed.apk"
