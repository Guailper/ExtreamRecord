$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
& .\gradlew.bat :app:assembleDebug :app:lintDebug --console=plain
if ($LASTEXITCODE) {throw "Gradle failed $LASTEXITCODE"}
New-Item -Force -ItemType Directory outputs | Out-Null
$out='outputs/JL-debug.apk'
$s='app/src/main'
Copy-Item app/build/outputs/apk/debug/app-debug.apk $out -Force
$signer=Join-Path $HOME 'AppData/Local/Android/Sdk/build-tools/35.0.0/lib/apksigner.jar'
if(Test-Path $signer){
  & "$env:JAVA_HOME/bin/java.exe" -jar $signer verify --verbose $out
  if($LASTEXITCODE){throw 'Signature check failed'}
}
$apk=[IO.Compression.ZipFile]::OpenRead((Resolve-Path $out))
try {
    $assets=Get-ChildItem "$s/assets" -Recurse -File
    foreach ($file in $assets){
        $name=[IO.Path]::GetRelativePath((Resolve-Path $s),$file.FullName).Replace('\','/')
        $entry=$apk.GetEntry($name)
        if(!$entry){throw "Missing asset $name"}
        $stream=$entry.Open()
        try {
            if((Get-FileHash -InputStream $stream).Hash -ne (Get-FileHash $file.FullName).Hash){throw "Corrupt asset $name"}
        } finally {$stream.Dispose()}
    }
    Write-Output "Validated $($assets.Count) APK assets"
} finally {$apk.Dispose()}

