$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
if(!(Test-Path google-services.json)){throw "Missing android/google-services.json"}
$config=Get-Content google-services.json -Raw | ConvertFrom-Json
if('kr.jobnote.dietitian' -notin $config.client.client_info.android_client_info.package_name){throw "Firebase package mismatch"}
$env:JAVA_HOME='C:\Program Files\Android\Android Studio\jbr'
$env:ANDROID_HOME="$env:LOCALAPPDATA\Android\Sdk"
$gradle=(Get-ChildItem "$env:USERPROFILE\.gradle\wrapper\dists\gradle-9.6.0-bin" -Recurse -Filter gradle.bat | Select-Object -First 1).FullName
$sign="$env:LOCALAPPDATA\JobNoteSigning"
$tool="$env:ANDROID_HOME\build-tools\36.0.0\apksigner.bat"
$env:JOBNOTE_OUTPUT=Join-Path $env:TEMP ("JobNote-"+[guid]::NewGuid().ToString("N"))
& $gradle --console plain assembleRelease
if($LASTEXITCODE){throw 'Gradle release failed'}
$apk=Get-ChildItem "$env:JOBNOTE_OUTPUT/outputs/apk/release" -Filter '*-unsigned.apk' | Select-Object -First 1
& $tool sign --ks "$sign\jobnote.p12" --ks-pass "file:$sign\keypass" --out ../JobNote.apk $apk.FullName
if($LASTEXITCODE){throw 'Signing failed'}
& $tool verify --print-certs ../JobNote.apk
if($LASTEXITCODE){throw 'Verification failed'}
