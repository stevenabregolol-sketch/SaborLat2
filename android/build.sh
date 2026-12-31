set -e
J=/usr/lib/android-sdk/platforms/android-23/android.jar; rm -rf out; mkdir -p out/c
javac -nowarn -source 8 -target 8 -bootclasspath $J -d out/c src/com/saborlatino/sales/Main.java 2>&1 | grep -v -i "warning\|^Note" || true
dalvik-exchange --dex --min-sdk-version=26 --output=out/classes.dex out/c
aapt package -f -M AndroidManifest.xml -S res -I $J -F out/u.apk
(cd out && aapt add u.apk classes.dex)
zipalign -f -p 4 out/u.apk out/a.apk
apksigner sign --ks key.jks --ks-pass file:key.pass --out Sabor-Sales.apk out/a.apk
